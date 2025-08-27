// The module 'vscode' contains the VS Code extensibility API
// Import the module and reference it with the alias vscode in your code below
import * as vscode from 'vscode';
import * as path from 'path';

// This method is called when your extension is activated
// Your extension is activated the very first time the command is executed
export function activate(context: vscode.ExtensionContext) {
  console.log('Congratulations, your extension "manine-commands" is now active!');

  // 注册所有命令
  context.subscriptions.push(
    // Manine: Run Scene
    vscode.commands.registerCommand('manine-commands.manineRunScene', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) { return; }
      const document = editor.document;
      const filePath = document.uri.fsPath;
      const fileName = path.basename(filePath);
      const sceneName = getSceneName(document);

      const terminal = vscode.window.activeTerminal || vscode.window.createTerminal('Manine Terminal');
			// --prerun --finder -w
      terminal.sendText(`manine ${filePath} ${sceneName}`);
      terminal.show();
    }),

    // Manine: Exit Scene
    vscode.commands.registerCommand('manine-commands.manineExit', () => {
      const terminal = vscode.window.activeTerminal;
      if (terminal) {
        terminal.sendText('\x03quit\n'); // 发送Ctrl+C和退出命令
      }
    }),
  );
}

// This method is called when your extension is deactivated
export function deactivate() {}

// 辅助函数: 从Python文件中提取场景名称
function getSceneName(document: vscode.TextDocument): string {
  const text = document.getText();
  const match = text.match(/class\s+([A-Za-z0-9_]+)\s*\(.*Scene\)/);
  return match ? match[1] : 'Scene';
}
