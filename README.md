# atendwa/codebook

[![PHP](https://img.shields.io/packagist/dependency-v/atendwa/codebook/php?label=php&color=777BB4)](https://packagist.org/packages/atendwa/codebook)
[![Laravel](https://img.shields.io/packagist/dependency-v/atendwa/codebook/illuminate%2Fsupport?label=laravel&color=FF2D20)](https://packagist.org/packages/atendwa/codebook)
[![Release](https://img.shields.io/packagist/v/atendwa/codebook?label=release&color=007EC6)](https://packagist.org/packages/atendwa/codebook)
[![License](https://img.shields.io/packagist/l/atendwa/codebook?label=license&color=97CA00)](https://github.com/atendwa/codebook/blob/develop/LICENSE.md)
[![Tests](https://github.com/atendwa/codebook/actions/workflows/tests.yml/badge.svg?branch=develop)](https://github.com/atendwa/codebook/actions/workflows/tests.yml)
[![Quality](https://github.com/atendwa/codebook/actions/workflows/quality.yml/badge.svg?branch=develop)](https://github.com/atendwa/codebook/actions/workflows/quality.yml)

Documentation for a project, written in Markdown and checked against its code, which you read at a local route of your Laravel application.

Chapters name the code they are about. Codebook puts the real code in, checks that every name still exists, and says when the code has changed since a
chapter was written. It uses no AI itself and uploads nothing. A book is either short **documentation** for anybody who is new to the project, or a book to
**learn** from.

## Requirements

- PHP 8.3 or newer
- Laravel 12 or 13, or [none](#without-laravel)
- Node 22 or newer on your computer, without npm packages

## Installation

```bash
composer require --dev atendwa/codebook
php artisan codebook skills                          # gives Claude Code the two skills, in every project
```

Then ask your agent to document the project. It uses the skill `writing-codebook` and writes the book in `.codebook/`.

Read it at **`/dev/codebook`** in your app. A reload shows what changed. The route exists only when `APP_ENV` is `local`, because the
pages hold your source code.

## Configuration

All are optional and go in `.env`.

| Name | Meaning |
|---|---|
| `CODEBOOK_PATH` | The folder with `book.json`. Without it, the first that exists: `.codebook`, `docs/codebook`, `codebook` |
| `CODEBOOK_ROUTE` | The address. `dev/codebook` without it |
| `CODEBOOK_ENABLED` | `false` hides it, also in the local environment |
| `CODEBOOK_NODE` | The full path of Node, when it is not found |
| `CODEBOOK_EDITOR` | `phpstorm` (without it), `vscode`, `cursor`, `zed`, an address with `{file}` and `{line}`, or empty for no button |
| `CODEBOOK_PROJECT_PATH` | Where the project is on your computer, when the app runs in a container. For the editor button |

An application that shows the books of several projects also sets `codebook.output`, the folder for the pages, and `codebook.home`, the address of its
link "All books", with `config()`.

## Usage

| Command | Job |
|---|---|
| `php artisan codebook` | Lists what is not true any more, and links that go nowhere. Ends with an error when there is something, so it can run in CI |
| `php artisan codebook facts` | Lists every command, scheduled task, job, observer, listener, package and more. Needs no book. `facts jobs` lists one kind |
| `php artisan codebook build` | Makes the pages from the terminal |
| `php artisan codebook gaps` | Suggests code that no chapter shows |
| `php artisan codebook confirm <chapter>` | Says you read a chapter again and it is right |
| `php artisan codebook skills` | Copies the skills to `~/.claude/skills`. After an update, `--force` replaces the old ones. To keep them in one project instead: `php artisan vendor:publish --tag=codebook-skills` |

### In a container

It is an ordinary route of your app: whatever serves the app, serves the book. It looks for the book only when somebody opens the page.
Outside the local environment a request does nothing for it.

**When the book covers more than this app** and the app runs in a container, the container must see all of it. Mount the folder above
as well, and set `CODEBOOK_PATH` to the book in there.

**In a container, or with php-fpm**, the web server often has no Node. Run `php artisan codebook build` where Node is. The app then shows
those pages, and says so at the top when they are older than the code.

### Without Laravel

For any project, or several books at once:

```bash
git clone https://github.com/atendwa/codebook.git && cd codebook
npm link                                             # gives you the command codebook
codebook skills                                      # gives Claude Code the two skills everywhere
codebook add /path/to/project                        # puts its book on your shelf
codebook serve                                       # http://localhost:4700
```

**Every book on your computer in one place**, without adding each: [Codebook library](https://github.com/atendwa/codebook-library). It finds the
books by itself, and runs in Docker with one command.

`codebook help` lists the rest.

### The skills

They are in `skills/`, and `codebook skills` gives them to Claude Code. Ask in your own words, or name one.

| Skill | Ask for example | What it does |
|---|---|---|
| `writing-codebook` | "Document this project" | Reads the project, writes the book, and checks every claim in it against the code. It tries what happens when another system fails, and looks for what is open to strangers |
| | "Teach me Go from this code" | The same, as a book to learn from |
| | "`codebook check` says reread. Update the book" | Corrects only the chapters whose code changed |
| | "Which projects in ~/projects have no book?" | Lists them, says when the book is on another branch, and writes what is missing |
| `codebook-notes` | "Note why we did this" | Saves the reasons behind a change, which code cannot tell later. `writing-codebook` turns notes into chapters |

In a large project, `writing-codebook` can ask a graph of the code made by [graphify](https://pypi.org/project/graphifyy/), when that is installed. It works without it.

An agent reads the first page of a skill, and the others only for the task they are about. So a small question stays cheap.

### Read

**Mark as read**, on the shelf, the first page of a book and the end of its print page, is for a book that you read on paper or before. The same button takes it back,
and what you had read chapter by chapter is still there. This is kept in your browser, for each address apart.

Choose any name in the code to see what uses it. `/` opens the search. **At a glance** lists what there is in the project. **Test
yourself** asks the questions of all chapters and says which to read again. It is for the reader's own use: the answers are in the page,
so it proves nothing to somebody else.

"Used by" comes from reading the code, not running it. Where that cannot be certain it says "possibly". PHP, Go, JavaScript, TypeScript, Python, Dart and Kotlin are understood. Files
in other languages can be shown whole.

The format is in [skills/writing-codebook/format.md](https://github.com/atendwa/codebook/blob/develop/skills/writing-codebook/format.md).

## Testing

How it works inside is a book too: `.codebook/`. Read it with `codebook add . && codebook serve`.

```bash
npm install --ignore-scripts && composer install
npm test                                             # makes build/ again, then tests the engine, with coverage
composer test:coverage                               # tests the Laravel package, with coverage
composer quality                                     # Pint, Rector, Sloppy, PHPStan and Pest
```

| Part | Job |
|---|---|
| `src/`, `config/` | The Laravel package: the route, the command, and when to build |
| `engine/` | The program that reads code, checks chapters and makes pages. `languages.js` and `inventory.js` are where a language or a kind of thing is added |
| `assets/` | The look and behaviour of the pages. Plain CSS and JavaScript |
| `build/` | The engine in one file, made by `npm run build`. **Commit it**: projects that install the package use this one |
| `skills/` | The two skills |
| `books/` | Your shelf: links to books in other projects. Git ignores it, because books hold source code |
| `tests/shop/` | A small Laravel project with documentation, as an example |

## Changelog

See [CHANGELOG.md](https://github.com/atendwa/codebook/blob/develop/CHANGELOG.md).

## License

MIT. See [LICENSE.md](https://github.com/atendwa/codebook/blob/develop/LICENSE.md). The fonts and the parser in `assets/` and `build/` keep their own licences, which are next to them.
