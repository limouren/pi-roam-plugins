# Pi Roam plugins

Personal plugins for [Pi Roam](https://github.com/earendil-works/pi).

| Plugin                                           | What it does                                                        |
| ------------------------------------------------ | ------------------------------------------------------------------- |
| [Auto-archive sessions](auto-archive/README.md)  | Archives inactive sessions after a number of days that you choose.  |
| [Desktop notifications](notifications/README.md) | Notifies your browser when Pi responds or fails after your message. |
| [Quote selection](quote-selection/README.md)     | Quotes the selected part of a message in your reply.                |

## Install

Clone this repository, then run:

```sh
pi-roam plugin install <folder>
```

Pi Roam loads all the plugins from that folder. You can turn each one off on the Plugins page.

## Change a plugin

1. Install Node 26.15.1 or later. Run `npm ci --ignore-scripts` once.
2. Edit the plugin.
3. Run `npm run format`, `npm run check` and `npm test`.
4. Select **Apply** on the Plugins page.

Oxlint and Oxfmt use the shared [Pi Roam preset](https://github.com/limouren/pi-roam-oxc).

To add a plugin, create its folder and add the folder name to `chord.plugins` in `package.json`.
