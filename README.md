# ClaudeDesk

A desktop client for [Claude Code](https://claude.ai/code) built with Electron. Chat with Claude directly from your desktop, with support for file references, image attachments, scheduled tasks, and custom skills.

![ClaudeDesk Screenshot](docs/screenshot.png)

## Features

- **Streaming chat** — real-time responses from Claude
- **Session history** — all conversations saved and browsable in the sidebar
- **Image support** — paste or drag-and-drop images directly into the chat
- **File references** — type `@` or drag files into the input to include file contents
- **Skills (slash commands)** — define reusable `/prompts` for common tasks
- **Scheduled tasks** — run Claude prompts on a cron schedule
- **Multiple themes** — Dark, Midnight, and Light UI themes
- **Syntax highlighting** — multiple code block themes

## Requirements

- macOS (primary platform; Windows/Linux experimental)
- [Claude Code CLI](https://docs.anthropic.com/en/docs/claude-code) installed and authenticated (`claude` must be available in your PATH)

## Installation

Download the latest `.dmg` from the [Releases](../../releases) page, open it, and drag ClaudeDesk to your Applications folder.

## Running from Source

```bash
# Clone the repo
git clone https://github.com/YOUR_USERNAME/claude-desk.git
cd claude-desk

# Install dependencies
npm install

# Start in development mode
npm run dev

# Build a distributable .app
npm run dist:mac
```

## Tech Stack

- [Electron](https://www.electronjs.org/) + [electron-vite](https://electron-vite.org/)
- [React](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/)
- [Tailwind CSS](https://tailwindcss.com/)
- [Zustand](https://zustand-demo.pmnd.rs/) for state management
- [Radix UI](https://www.radix-ui.com/) for accessible components

## License

MIT — see [LICENSE](LICENSE) for details.
