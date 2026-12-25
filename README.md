# Codebook

A book about a project, kept in the project. Chapters are Markdown and name the code they are about. Codebook puts the real code in,
checks that every name still exists, and says when the code has changed since a chapter was written. It uses no AI itself and uploads
nothing.

There are two kinds: short **documentation** for anybody who is new to the project or comes back to it, and a book to **learn** from.

## Install in a Laravel project

Needs PHP 8.3, Laravel 12 or 13, and Node 22 or newer on your computer. No npm packages.

```bash
composer require --dev atendwa/codebook
php artisan codebook skills                          # gives Claude Code the two skills, in every project
```

Then ask your agent to document the project. It uses the skill `writing-codebook` and writes the book in `.codebook/`.

Read it at **`/dev/codebook`** in your app. A reload shows what changed. The route exists only when `APP_ENV` is `local`, because the
pages hold your source code.

| Command | Job |
|---|---|
| `php artisan codebook` | Lists what is not true any more, and links that go nowhere. Ends with an error when there is something, so it can run in CI |
| `php artisan codebook facts` | Lists every command, scheduled task, job, observer, listener, package and more. Needs no book |
| `php artisan codebook build` | Makes the pages from the terminal |
| `php artisan codebook gaps` | Suggests code that no chapter shows |
| `php artisan codebook confirm <chapter>` | Says you read a chapter again and it is right |
| `php artisan codebook skills` | Copies the skills to `~/.claude/skills`. After an update, `--force` replaces the old ones. To keep them in one project instead: `php artisan vendor:publish --tag=codebook-skills` |

### Settings

All are optional and go in `.env`.

| Name | Meaning |
|---|---|
| `CODEBOOK_PATH` | The folder with `book.json`. Without it, the first that exists: `.codebook`, `docs/codebook`, `codebook` |
| `CODEBOOK_ROUTE` | The address. `dev/codebook` without it |
| `CODEBOOK_ENABLED` | `false` hides it, also in the local environment |
| `CODEBOOK_NODE` | The full path of Node, when it is not found |
| `CODEBOOK_EDITOR` | `phpstorm` (without it), `vscode`, `cursor`, `zed`, an address with `{file}` and `{line}`, or empty for no button |
| `CODEBOOK_PROJECT_PATH` | Where the project is on your computer, when the app runs in a container. For the editor button |

It is an ordinary route of your app: whatever serves the app, serves the book. It looks for the book only when somebody opens the page.
Outside the local environment a request does nothing for it.

**When the book covers more than this app** and the app runs in a container, the container must see all of it. Mount the folder above
as well, and set `CODEBOOK_PATH` to the book in there.

**In a container, or with php-fpm**, the web server often has no Node. Run `php artisan codebook build` where Node is. The app then shows
those pages, and says so at the top when they are older than the code.

## Without Laravel, or several books at once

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

## Read

Choose any name in the code to see what uses it. `/` opens the search. **At a glance** lists what there is in the project. **Test
yourself** asks the questions of all chapters and says which to read again. It is for the reader's own use: the answers are in the page,
so it proves nothing to somebody else.

"Used by" comes from reading the code, not running it. Where that cannot be certain it says "possibly". PHP, Go, JavaScript, TypeScript, Python, Dart and Kotlin are understood. Files
in other languages can be shown whole.

The format is in [skills/writing-codebook/format.md](skills/writing-codebook/format.md).

## Work on Codebook

How it works inside is a book too: `.codebook/`. Read it with `codebook add . && codebook serve`.

```bash
npm install --ignore-scripts && composer install
npm test                                             # makes build/ again, then tries the engine
composer quality                                     # style, static analysis and the Laravel tests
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

## Licence

[MIT](LICENSE). The fonts and the parser in `assets/` and `build/` keep their own licences, which are next to them.
