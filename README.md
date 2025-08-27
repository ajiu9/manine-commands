# Manine Commands

A VS Code extension for Manim animation development, providing essential commands to streamline your workflow.

## Features
- **Run Manim Scene**: Execute Manim scenes directly from the editor with smart cursor detection
- **Exit Manim Process**: Cleanly terminate running Manim processes
- **Checkpoint Paste Commands**: Multiple paste options for code checkpointing
- **Mirrored Directory Opening**: Quick access to related project directories

## Requirements
- ManimGL installed and available in PATH
- Python 3.7 or higher
- VS Code 1.80.0 or higher

## Usage
1. Open a Manim Python file
2. Use command palette (Ctrl+Shift+P) to run:
   - `Manine: Run Scene` to execute the current scene
   - `Manine: Exit` to stop running Manim processes
   - Various paste commands for checkpoint management

## Extension Settings
This extension contributes the following settings:
- `manineCommands.terminalName`: Custom name for Manine terminal instances

## Known Issues
- Focus management may vary between different VS Code window configurations
- Line number detection works best with standard Python class formatting

## Release Notes
### 0.0.1
Initial release with core functionality

This is the README for your extension "manine-commands". After writing up a brief description, we recommend including the following sections.

## Features

Describe specific features of your extension including screenshots of your extension in action. Image paths are relative to this README file.

For example if there is an image subfolder under your extension project workspace:

\!\[feature X\]\(images/feature-x.png\)

> Tip: Many popular extensions utilize animations. This is an excellent way to show off your extension! We recommend short, focused animations that are easy to follow.

## Requirements

If you have any requirements or dependencies, add a section describing those and how to install and configure them.

## Extension Settings

Include if your extension adds any VS Code settings through the `contributes.configuration` extension point.

For example:

This extension contributes the following settings:

* `myExtension.enable`: Enable/disable this extension.
* `myExtension.thing`: Set to `blah` to do something.

## Known Issues

Calling out known issues can help limit users opening duplicate issues against your extension.

## Release Notes

Users appreciate release notes as you update your extension.

### 1.0.0

Initial release of ...

### 1.0.1

Fixed issue #.

### 1.1.0

Added features X, Y, and Z.
