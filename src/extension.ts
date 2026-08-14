import * as vscode from 'vscode';
import { exec } from 'node:child_process';
import * as path from 'node:path';

// ---------------------------------------------------------------------------
// IPython state tracking (terminal name → is in IPython session)
// ---------------------------------------------------------------------------
const ipythonState = new Map<string, boolean>();
const firstRunTime = new Map<string, number>(); // terminal → timestamp of first-run command
const ipythonFile = new Map<string, string>();  // terminal → file path loaded in IPython

// ---------------------------------------------------------------------------
// Config helpers
// ---------------------------------------------------------------------------
function config() {
  return vscode.workspace.getConfiguration('manine-commands');
}

function backend(): string {
  return config().get<string>('backend', 'manimgl');
}

// ---------------------------------------------------------------------------
// Terminal helpers
// ---------------------------------------------------------------------------
function findOrCreateTerminal(name: string): vscode.Terminal {
  const existing = vscode.window.terminals.find(t => t.name === name);
  return existing ?? vscode.window.createTerminal(name);
}

function sendText(
  terminal: vscode.Terminal,
  text: string,
  opts: { center?: boolean; newline?: boolean } = {},
) {
  const { center = true, newline = true } = opts;
  if (center) {
    terminal.sendText('\x0C', false); // Ctrl+L
  }
  terminal.sendText(text, newline);
}

function isIpython(name: string): boolean {
  const exists = vscode.window.terminals.some(t => t.name === name);
  if (!exists) {
    ipythonState.delete(name);
    firstRunTime.delete(name);
    return false;
  }
  // Only report active after at least 5 seconds since first command (give manimgl time to start)
  const startTime = firstRunTime.get(name);
  if (startTime && Date.now() - startTime < 5000) {
    return false;
  }
  return ipythonState.get(name) ?? false;
}

function setIpython(name: string, active: boolean) {
  ipythonState.set(name, active);
}

// ---------------------------------------------------------------------------
// Scene parsing
// ---------------------------------------------------------------------------
interface SceneInfo {
  sceneName: string;
  classLine: number;       // 0-based line of "class Xxx(…Scene):"
  constructEndLine: number; // 0-based last meaningful line of construct()
}

/**
 * Parse the document to find:
 *  - the Scene class the cursor is inside
 *  - the last line of that class's construct() method (for -e embed)
 */
function getSceneInfo(document: vscode.TextDocument, cursorLine: number): SceneInfo {
  const text = document.getText();
  const lines = text.split('\n');
  const classRegex = /^(\s*)class\s+([A-Za-z0-9_]+)\s*\(.*\):/;

  // Collect all class definitions
  const classes: Array<{ name: string; line: number; indent: number }> = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(classRegex);
    if (m) {
      classes.push({ name: m[2], line: i, indent: m[1].length });
    }
  }

  // Find the class before (or at) the cursor
  const target = classes
    .filter(c => c.line <= cursorLine)
    .sort((a, b) => b.line - a.line)[0];

  if (!target) {
    throw new Error('No class definition found before cursor');
  }

  const constructEnd = findConstructEnd(lines, target.line, target.indent);

  return { sceneName: target.name, classLine: target.line, constructEndLine: constructEnd };
}

/**
 * Find the last line of construct() within a class body.
 * Works by scanning line-by-line using indentation.
 */
function findConstructEnd(lines: string[], classLine: number, classIndent: number): number {
  const methodIndent = classIndent + 4; // standard 4-space indent for methods
  const defPattern = /^\s*def\s/;
  let constructStart = -1;

  // Step 1: find "def construct(self)"
  for (let i = classLine + 1; i < lines.length; i++) {
    const line = lines[i];
    const indent = line.search(/\S/);
    if (indent === -1) { continue; }
    if (indent <= classIndent) { break; }

    if (indent === methodIndent && /def\s+construct\s*\(/.test(line)) {
      constructStart = i;
      break;
    }
  }

  if (constructStart === -1) {
    return findClassEnd(lines, classLine, classIndent);
  }

  // Step 2: find where construct() ends
  for (let i = constructStart + 1; i < lines.length; i++) {
    const line = lines[i];
    const indent = line.search(/\S/);
    if (indent === -1) { continue; }

    if (indent <= classIndent) { return i - 1; }
    if (indent <= methodIndent && defPattern.test(line)) { return i - 1; }
  }

  return lines.length - 1;
}

function findClassEnd(lines: string[], classLine: number, classIndent: number): number {
  for (let i = classLine + 1; i < lines.length; i++) {
    const indent = lines[i].search(/\S/);
    if (indent !== -1 && indent <= classIndent) { return i - 1; }
  }
  return lines.length - 1;
}

// ---------------------------------------------------------------------------
// Command builders
// ---------------------------------------------------------------------------

/** Escape a path for use in a shell command. */
function escapePath(p: string): string {
  return p.replace(/(["\s\\])/g, '\\$1');
}

/** Get relative path from workspace root to the file */
function getRelativePath(filePath: string): string {
  const workspaceFolders = vscode.workspace.workspaceFolders;
  if (!workspaceFolders || workspaceFolders.length === 0) {
    return path.basename(filePath);
  }
  const workspaceRoot = workspaceFolders[0].uri.fsPath;
  const relative = path.relative(workspaceRoot, filePath);
  return relative || path.basename(filePath);
}

/** Build the *first-run* manim command that renders and enters IPython. */
function buildFirstRunCommand(
  filePath: string, sceneName: string,
  cursorLine: number, classLine: number,
): string {
  const b = backend();
  const style = config().get<string>('commandStyle', 'simple');
  const prefix = config().get<string>('shellPrefix', '');

  // Build manim command part
  const manimCmd = (cursorLine !== classLine)
    ? `${b} ${escapePath(getRelativePath(filePath))} ${sceneName} -s -e ${cursorLine + 1}`
    : `${b} ${escapePath(getRelativePath(filePath))} ${sceneName}`;

  // Simple style: just the command (with optional shell prefix)
  if (style === 'simple') {
    return prefix ? `${prefix} ${manimCmd}` : manimCmd;
  }

  // Full style: cd + PYTHONPATH
  const dir = path.dirname(filePath);
  const parts: string[] = [];
  parts.push(`cd ${escapePath(dir)}`);
  if (prefix) {
    parts.push(`PYTHONPATH=. ${prefix} ${manimCmd}`);
  } else {
    parts.push(`PYTHONPATH=. ${manimCmd}`);
  }
  return parts.join(' && ');
}

/** Build the Render command (staged, no enter). */
function buildRenderCommand(filePath: string, sceneName: string): string {
  const b = backend();
  const style = config().get<string>('commandStyle', 'simple');
  const prefix = config().get<string>('shellPrefix', '');

  const manimCmd = `${b} ${escapePath(getRelativePath(filePath))} ${sceneName} --prerun -w`;

  // Simple style: just the command (with optional shell prefix)
  if (style === 'simple') {
    return prefix ? `${prefix} ${manimCmd}` : manimCmd;
  }

  // Full style: cd + PYTHONPATH
  const dir = path.dirname(filePath);
  const parts: string[] = [];
  parts.push(`cd ${escapePath(dir)}`);
  if (prefix) {
    parts.push(`PYTHONPATH=. ${prefix} ${manimCmd}`);
  } else {
    parts.push(`PYTHONPATH=. ${manimCmd}`);
  }
  return parts.join(' && ');
}

// ---------------------------------------------------------------------------
// Checkpoint paste
// ---------------------------------------------------------------------------
function checkpointPaste(editor: vscode.TextEditor, args: string = '') {
  const doc = editor.document;
  const sel = editor.selection;
  const terminalName = 'Manim';

  doc.save();

  const selectedText = sel.isEmpty
    ? doc.lineAt(sel.active.line).text.trim()
    : doc.getText(sel);

  const firstLine = selectedText.split('\n')[0].trimStart();
  const startsWithComment = firstLine.startsWith('#');

  let command: string;
  if (selectedText.split('\n').length === 1 && !startsWithComment) {
    command = selectedText;
  } else {
    const comment = startsWithComment ? firstLine : '#';
    const lineCount = selectedText.split('\n').length;
    command = `checkpoint_paste(${args}) ${comment} (${lineCount} lines)`;
  }

  // checkpoint_paste() in manimgl reads from the system clipboard
  vscode.env.clipboard.writeText(selectedText);

  const terminal = findOrCreateTerminal(terminalName);
  sendText(terminal, command, { center: true, newline: true });

  vscode.window.showTextDocument(doc, editor.viewColumn);
}

// ---------------------------------------------------------------------------
// Extension activation
// ---------------------------------------------------------------------------
export function activate(context: vscode.ExtensionContext) {
  console.log('manine-commands activated');

  // Reset IPython state when a terminal is closed
  context.subscriptions.push(
    vscode.window.onDidCloseTerminal(terminal => {
      ipythonState.delete(terminal.name);
    }),
  );

  // ── RunScene (restart) ────────────────────────────────────────────────
  context.subscriptions.push(
    vscode.commands.registerCommand('manine-commands.manineRunScene', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        vscode.window.showErrorMessage('No active editor');
        return;
      }

      const doc = editor.document;
      await doc.save();

      const terminalName = 'Manim';
      const terminal = findOrCreateTerminal(terminalName);

      try {
        const cursorLine = editor.selection.active.line;

        if (isIpython(terminalName)) {
          // Already in IPython → quit first, then restart
          terminal.sendText('\x03', false);
          terminal.sendText('\x0C', false);
          terminal.sendText('quit');
          setTimeout(() => {
            const { sceneName, classLine } = getSceneInfo(doc, cursorLine);
            const command = buildFirstRunCommand(doc.uri.fsPath, sceneName, cursorLine, classLine);
            sendText(terminal, command, { center: false });
          }, 200);
        } else {
          // First run → send directly
          const { sceneName, classLine } = getSceneInfo(doc, cursorLine);
          const command = buildFirstRunCommand(doc.uri.fsPath, sceneName, cursorLine, classLine);
          sendText(terminal, command);
          firstRunTime.set(terminalName, Date.now());
          setTimeout(() => setIpython(terminalName, true), 3000);
        }

        setTimeout(() => terminal.show(), 500);
      } catch (e) {
        vscode.window.showErrorMessage(e instanceof Error ? e.message : 'RunScene failed');
      }
    }),
  );

  // ── Reload (quick, without restarting manimgl) ────────────────────────
  context.subscriptions.push(
    vscode.commands.registerCommand('manine-commands.manineReload', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        vscode.window.showErrorMessage('No active editor');
        return;
      }

      const doc = editor.document;
      await doc.save();

      const cursorLine = editor.selection.active.line;
      const terminalName = 'Manim';
      const terminal = findOrCreateTerminal(terminalName);

      sendText(terminal, `reload(${cursorLine + 1})`);
      vscode.window.showTextDocument(doc, editor.viewColumn);
    }),
  );

  // ── Exit ──────────────────────────────────────────────────────────────
  context.subscriptions.push(
    vscode.commands.registerCommand('manine-commands.manineExit', () => {
      const terminalName = 'Manim';
      const terminal = findOrCreateTerminal(terminalName);

      terminal.sendText('\x03', false); // Ctrl+C
      setTimeout(() => {
        terminal.sendText('\x0C', false); // Ctrl+L clear
        terminal.sendText('quit');
      }, 100);

      setIpython(terminalName, false);
      terminal.show();
    }),
  );

  // ── CheckpointPaste ───────────────────────────────────────────────────
  context.subscriptions.push(
    vscode.commands.registerCommand('manine-commands.manineCheckpointPaste', () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        vscode.window.showErrorMessage('No active editor');
        return;
      }
      checkpointPaste(editor);
    }),
  );

  // ── RecordedCheckpointPaste ───────────────────────────────────────────
  context.subscriptions.push(
    vscode.commands.registerCommand('manine-commands.manineRecordedCheckpointPaste', () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        vscode.window.showErrorMessage('No active editor');
        return;
      }
      checkpointPaste(editor, 'record=True, progress_bar=False');
    }),
  );

  // ── SkippedCheckpointPaste ────────────────────────────────────────────
  context.subscriptions.push(
    vscode.commands.registerCommand('manine-commands.manineSkippedCheckpointPaste', () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        vscode.window.showErrorMessage('No active editor');
        return;
      }
      checkpointPaste(editor, 'skip=True');
    }),
  );

  // ── Render ────────────────────────────────────────────────────────────
  context.subscriptions.push(
    vscode.commands.registerCommand('manine-commands.manineRender', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        vscode.window.showErrorMessage('No active editor');
        return;
      }

      const doc = editor.document;
      await doc.save();

      try {
        const { sceneName } = getSceneInfo(doc, editor.selection.active.line);
        const command = buildRenderCommand(doc.uri.fsPath, sceneName);

        await vscode.env.clipboard.writeText(command);

        const terminal = findOrCreateTerminal('Rendering');
        sendText(terminal, command, { center: true, newline: false });
        terminal.show();

        vscode.window.showInformationMessage(`Render staged: ${command}`);
      } catch (e) {
        vscode.window.showErrorMessage(e instanceof Error ? e.message : 'Render failed');
      }
    }),
  );

  // ── OpenMirroredDirectory ─────────────────────────────────────────────
  context.subscriptions.push(
    vscode.commands.registerCommand('manine-commands.manineOpenMirroredDirectory', () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        vscode.window.showErrorMessage('No active editor');
        return;
      }

      const filePath = editor.document.uri.fsPath;
      const cfg = config();
      const source = cfg.get<string>('mirroredDirectory.source', '');
      const target = cfg.get<string>('mirroredDirectory.target', '');

      let openPath: string;

      if (source && target && filePath.startsWith(source)) {
        openPath = target + filePath.substring(source.length).replace(/\.py$/, '');
      } else {
        openPath = filePath.replace(/\.py$/, '');
      }

      exec(`open "${openPath}"`, (error: Error | null) => {
        if (error) {
          vscode.window.showErrorMessage(`Failed to open: ${openPath}`);
        }
      });
    }),
  );
}

export function deactivate() {}
