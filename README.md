# Pi Roam plugins

Personal plugins for [Pi Roam](https://github.com/earendil-works/pi).

| Plugin                                               | What it does                                                        |
| ---------------------------------------------------- | ------------------------------------------------------------------- |
| [Auto-archive sessions](src/auto-archive/README.md)  | Archives inactive sessions after a number of days that you choose.  |
| [Desktop notifications](src/notifications/README.md) | Notifies your browser when Pi responds or fails after your message. |
| [Quote selection](src/quote-selection/README.md)     | Quotes the selected part of a message in your reply.                |

## Install

```sh
pi-roam plugin install https://github.com/limouren/pi-roam-plugins.git
```

Pi Roam installs all three plugins. You can turn each one off on the Plugins page.

## Development

Use Node.js 26.15.1 or later. Clone this repository and run the following commands from its root:

```sh
npm ci --ignore-scripts
npm run format
npm run check
npm test
```

To test local changes, install your checkout instead of the GitHub version:

```sh
pi-roam plugin install .
```

After you edit a plugin, select **Apply** on the Plugins page.

Oxlint and Oxfmt use the shared [Pi Roam preset](https://github.com/limouren/pi-roam-oxc).

To add a plugin, create its folder in `src/`.
