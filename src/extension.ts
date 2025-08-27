// The module 'vscode' contains the VS Code extensibility API
// Import the module and reference it with the alias vscode in your code below
import * as vscode from 'vscode';

// This method is called when your extension is activated
// Your extension is activated the very first time the command is executed
export function activate(context: vscode.ExtensionContext) {
  console.log('Congratulations, your extension "manine-commands" is now active!');

  // 注册所有命令
  context.subscriptions.push(
    // Manine: Run Scene
    vscode.commands.registerCommand('manine-commands.manineRunScene', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
          vscode.window.showErrorMessage('没有活动的编辑器窗口');
          return;
      }

      try {
          // 保存当前文件
          await editor.document.save();
          const document = editor.document;
          const filePath = document.uri.fsPath;
          const cursorLine = editor.selection.active.line;

          // 获取场景信息
          const {name: sceneName, line: sceneLine} = getSceneInfo(document, cursorLine);

          // 构建命令参数
          const cmds = ['manine', filePath, sceneName];
          let enter = false;

          // 添加行号参数（如果光标不在场景定义行）
          if (cursorLine !== sceneLine) {
              // cmds.push(`-se ${cursorLine + 1}`); // VS Code行号从0开始，Manim需要从1开始
              enter = true;
          }

          const command = cmds.join(' ');

          // 复制命令到剪贴板
          await vscode.env.clipboard.writeText(command);

          // 获取或创建终端
          const terminal = vscode.window.activeTerminal || vscode.window.createTerminal('Manine Terminal');

          // 确保终端就绪后发送命令（模拟Sublime的延迟）
          setTimeout(() => {
              terminal.sendText(command);
              terminal.show();

              // 焦点管理
              if (enter) {
                  // 保持光标在编辑器
                  vscode.window.showTextDocument(document, editor.viewColumn);
              } else {
                  // 切换到终端
                  terminal.show();
              }
          }, 500); // 500ms延迟确保终端就绪

          vscode.window.showInformationMessage(`已发送命令到终端: ${sceneName}`);
      } catch (error) {
          vscode.window.showErrorMessage(error instanceof Error ? error.message : '运行场景时发生错误');
      }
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

// 辅助函数: 从Python文件中提取场景名称和行号
function getSceneInfo(document: vscode.TextDocument, cursorLine: number): {name: string, line: number} {
    const text = document.getText();
    const allLines = text.split('\n');
    const classLines: Array<{name: string, line: number}> = [];

    // 匹配所有继承Scene的类定义
    const classRegex = /class\s+([A-Za-z0-9_]+)\s*\(.*Scene\):/g;
    let match: RegExpExecArray | null;
    while ((match = classRegex.exec(text)) !== null) {
        const lineNumber = allLines.findIndex(line => line.includes(match![0]));
        if (lineNumber !== -1) {
            classLines.push({
                name: match[1],
                line: lineNumber
            });
        }
    }

    // 找到光标前最后一个类定义
    const targetClass = classLines
        .filter(cls => cls.line <= cursorLine)
        .sort((a, b) => b.line - a.line)[0];

    if (!targetClass) {
        throw new Error('未找到有效的Scene类定义');
    }
    return targetClass;
}
// function getSceneName(document: vscode.TextDocument): string {
//   const text = document.getText();
//   const match = text.match(/class\s+([A-Za-z0-9_]+)\s*\(.*Scene\)/);
//   return match ? match[1] : 'Scene';
// }
