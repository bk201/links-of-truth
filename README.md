# Links of Truth

A Chrome extension that turns text patterns into clickable links on the domains
you choose. Links are added only in your browser; nobody else sees them.

## Showcase

These screenshots use a demo page and placeholder tickets.

**Comments:** IDs in text and code become links, with a dashed underline and a
light purple background.

<img src="docs/comment.png" width="620" alt="A comment in which SURE-1234 and SURE-1240 are links, including one inside a code block">

**Buttons:** the text stays clickable as before, and a link icon appears next to it.

<img src="docs/button.png" width="380" alt="A Ticket field showing SURE-1251 followed by a small link icon">

**Popup:** click the extension icon to list the links on the page.

<img src="docs/popup.png" width="328" alt="The popup, listing three links with their addresses and how often each appears">

## Install

Requires Chrome 102 or later. There is no build step.

1. Download the zip from the latest release and unzip it into a folder you will
   keep. Or clone this repository.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the folder that contains
   `manifest.json`.
4. Open the extension's popup and click **Manage rules**.

To update, replace the files in the same folder, then click **Reload** on the
extension in `chrome://extensions`. Using the same folder keeps your rules.

## Example

This rule turns `SURE-1234` on GitHub into a link to
`https://a.customize-link/SURE_1234`. The visible text stays `SURE-1234`.

| Field         | Value                                |
| ------------- | ------------------------------------ |
| Name          | SURE tickets                         |
| Regex pattern | `\bSURE-(\d+)\b`                     |
| URL template  | `https://a.customize-link/SURE_{1}`  |
| Domains       | `github.com`                         |

Save the rule, allow access when Chrome asks, and refresh any open GitHub tabs.

## Rules

- **Pattern:** a case-sensitive JavaScript regex. It must not match empty text.
- **URL template:** `{0}` is the full match, and `{1}`, `{2}`… are capture
  groups. Inserted values are URL-encoded. The URL must use `http:` or
  `https:`, and placeholders may appear only after the host.
- **Domains:** `github.com` matches only that host. `*.example.com` matches
  `example.com` and all of its subdomains. `localhost` and IPv4 addresses work
  too. A domain covers all of its ports, so ports are not accepted.
- **Order:** if two rules match overlapping text, the one higher in the list wins.

Added links have a dashed underline and a light purple background, so you can
tell them from the page's own. Hovering shows "Added by Links of Truth".

Text inside a button, such as an editable project field on GitHub, stays as it
is so that clicking it still works. A small link icon appears after it instead.

Changes apply to newly loaded pages, so refresh open tabs after making one.

The popup switches links on or off for the current hostname. It also lists the
links found on the page, each one once. Only text that is loaded in the page
when you open the popup is included.

To turn links off for part of a site, such as one repository, add its address
under **Skipped pages**, e.g. `https://github.com/owner/repo`. This covers every
page below it too. This project's own repository is in the list by default, and
you can remove it.

**Export** saves your rules as JSON. The file contains your URLs, so take care
where you share it. **Import** adds rules after the existing ones and skips
duplicates. If any rule in the file is invalid, nothing is imported. Skipped
pages are not included in the file.

## Permissions

| Permission                 | Why                                                       |
| -------------------------- | --------------------------------------------------------- |
| `storage`                  | Keeps rules in `chrome.storage.local` on this computer.   |
| `scripting`                | Runs the linking script on the domains you granted.       |
| `activeTab`                | Lets the popup see which site you are on when you open it. |
| `optional_host_permissions` | Lets the extension ask for a rule's domains.             |

The extension has no site access when installed. It asks for a rule's domains
when you save the rule. If you decline, the rule is kept and shown as "Needs
permission", with a **Grant access** button. Access is given up when no rule
uses a domain any more. Disabled rules keep their access.

There are no analytics, network requests or remote code.

Link addresses are kept out of the page's own HTML and out of text you copy.
Otherwise, features such as GitHub's "Quote reply" could put your private URLs
in a public comment.

## Known limitations

- Text that is already a link is skipped. GitHub often links titles in lists.
- A match split across elements, for example by syntax highlighting, is not found.
- Links work only on text that is on the page. Sites may load long files or
  diffs as you scroll, and may cover code with a layer that blocks clicks.
- Shadow DOM and iframes are not searched.
- JavaScript cannot time out a regex. A pattern with nested repetition, such as
  `(a+)+b`, can freeze a page.
- A wildcard on a shared suffix, such as `*.co.uk`, is accepted but very broad.

## Development

```sh
npm test
```

Tests need Node.js 22 or later and have no dependencies. They cover the pure
functions in `src/core/`. The code that touches pages is in `src/content/`, and
`src/background.js` keeps script registrations and site access in sync with the
rules.

To release a version, set the same version in `manifest.json` and
`package.json`, commit, then push a matching tag such as `v0.1.0`. A GitHub
workflow runs the tests and publishes a zip on the Releases page.

Use placeholder URLs in code, tests and docs. Never commit real internal ones.
