# Changelog

All notable changes to `atendwa/codebook` are documented here, in the form of [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Changed

- Every book is blue inside. The `color` of a book is only on its cover in a list of books.

## [0.3.7] - 2026-12-31

### Changed

- Newer versions of the parts inside the pages: the Markdown reader, the colouring of code and the font for code. Books look the same.

## [0.3.6] - 2026-12-29

### Added

- A button to mark a whole book as read, and to take that back: on the shelf, on the first page of a book and at the end of its print page.
- `codebook facts` can list one kind, such as `codebook facts . jobs` or `php artisan codebook facts jobs`.
- The skill `writing-codebook` finds which of several projects have no book, and knows what to do when repositories share code. It also looks for what is open to strangers,
  tries what happens when another system fails, and has a command that lists the claims to verify.
- In a large project the skill can use a graph made by graphify to find who uses what, when that is installed.

### Changed

- The skill gives a small package a small book: 2 to 5 chapters.
- The argument of `php artisan codebook` is called `name` instead of `chapter`. This matters only to code that passes it by name.

## [0.3.5] - 2026-12-27

### Fixed

- When Codebook may not write its pages, the page says so and names the folder. It showed an error page before.

### Changed

- The JavaScript tests report their coverage, beside that of PHP, and fail when it drops.
- The pages use version 6 of the Jost and JetBrains Mono fonts.

## [0.3.4] - 2026-12-26

### Added

- `type` and `public` in `book.json` say whether a book is about a project, a package or a mobile app, and whether anyone can install it.

### Changed

- The PHP side is split into small classes. Settings, commands, the route and the pages are the same.

## [0.3.3] - 2026-12-25

- Says when `lock.json` is missing, and keeps long line numbers on one line.

## [0.3.2] - 2026-12-25

- Understands Python, and Dart classes after a typedef.

## [0.3.1] - 2026-12-25

- Lists what the plugins of NativePHP add to an Android app.
- A web address after the word "token" is no longer taken for a secret.

## [0.3.0] - 2026-12-25

- Understands Dart, Kotlin and TypeScript, and lists what Android starts, permissions and Flutter packages.
- The name of a file stays visible in long paths.

## [0.2.3] - 2026-12-25

- One font for all text.

## [0.2.2] - 2026-12-25

- The next chapter is a link, and `check` finds links that go nowhere.

## [0.2.1] - 2026-12-25

- The books of one project share a colour, and every page shows in the contents where you are.
- Reads commands with a named signature, and the timing around a schedule group.

## [0.2.0] - 2026-12-25

- A colour for each book, support for JavaScript, a command that installs the skills, and a book about Codebook itself.

## [0.1.2] - 2026-12-25

- Leaves ignored files out without Git as well, and does nothing outside the local environment.

## [0.1.1] - 2026-12-25

- Shows books about several programs correctly inside an application.

## [0.1.0] - 2026-12-24

- First release.

[0.3.7]: https://github.com/atendwa/codebook/compare/v0.3.6...v0.3.7
[0.3.6]: https://github.com/atendwa/codebook/compare/v0.3.5...v0.3.6
[0.3.5]: https://github.com/atendwa/codebook/compare/v0.3.4...v0.3.5
[0.3.4]: https://github.com/atendwa/codebook/compare/v0.3.3...v0.3.4
[0.3.3]: https://github.com/atendwa/codebook/compare/v0.3.2...v0.3.3
[0.3.2]: https://github.com/atendwa/codebook/compare/v0.3.1...v0.3.2
[0.3.1]: https://github.com/atendwa/codebook/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/atendwa/codebook/compare/v0.2.3...v0.3.0
[0.2.3]: https://github.com/atendwa/codebook/compare/v0.2.2...v0.2.3
[0.2.2]: https://github.com/atendwa/codebook/compare/v0.2.1...v0.2.2
[0.2.1]: https://github.com/atendwa/codebook/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/atendwa/codebook/compare/v0.1.2...v0.2.0
[0.1.2]: https://github.com/atendwa/codebook/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/atendwa/codebook/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/atendwa/codebook/releases/tag/v0.1.0
