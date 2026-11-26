# Skills Update for Orca

An [Orca](https://orca.dev) plugin that shows a `Skills` button in the status bar. The button tells you when your global [skills](https://github.com/vercel-labs/skills) or the `twg` CLI have updates, and updates them when you click it.

This plugin is unofficial. The Orca project and the skills project did not make it and do not endorse it.

## What it does

1. When Orca starts the plugin, the plugin runs `npx -y skills check -g` and `twg upgrade --check`.
2. It runs the same check again every 24 hours.
3. If an update exists, the button shows a download icon. The tooltip names the skills that have updates, and `twg` if it has one.
4. If no update exists, the button shows a refresh icon.
5. When you click the button, the plugin runs `npx -y skills update -g -y`, then `twg upgrade -y`. Each command can run for 10 minutes at most. Then the plugin checks again.

If an update fails, the button keeps the download icon and the tooltip says `Update failed — orca plugin logs`. If the check fails, for example without a network, the tooltip says `Update check failed — orca plugin logs`. `orca plugin logs and3r817.skills-update` shows the command output.

## What it does not do

- It does not update anything without a click.
- It does not update project skills, the skills that Orca bundles, or Claude Code plugins.
- It does not run on Windows.

## Requirements

- Orca 1.4.248 or later
- Node.js, with `npx` on the `PATH` of Orca
- `twg` on the `PATH` of Orca, optional. If `twg` is not installed, the plugin checks and updates only skills.
- macOS or Linux

## Install

```sh
orca plugin install and3r817/orca-skills-update
```

Orca asks for approval. The plugin runs its own code with your user account. It runs only `npx` and `twg`.

## Develop

```sh
orca plugin types .
orca plugin test .
orca plugin validate .
orca plugin dev watch .
```

Disable the installed plugin before you run `orca plugin dev watch .`, because two workers show two buttons.

## License

MIT
