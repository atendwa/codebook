# Several projects

## Which have no book?

This lists every repository without one. Behind it are the branches that do have one.

```bash
root=/path/to/projects
find "$root" -maxdepth 5 \( -name node_modules -o -name vendor -o -name .claude -o -name .dump \) -prune -o -name .git -print | sort | while read -r git; do
  project=${git%/.git}
  [ -n "$(find "$project" -maxdepth 4 \( -name node_modules -o -name vendor -o -name .claude -o -name tests \) -prune -o -path '*codebook/book.json' -print -quit 2>/dev/null)" ] && continue
  echo "$project: $(git -C "$project" for-each-ref --format='%(refname:short)' | while read -r branch; do
    git -C "$project" cat-file -e "$branch:.codebook/book.json" 2>/dev/null && echo "$branch"
  done | head -3 | paste -sd ' ')"
done
```

- **A branch is named:** the book exists, and this checkout is behind. Tell the owner. Do not write a second one, and do not switch branches in their folder.
- **Two folders with the same remote** are one project and need one book.
- **Folders without git** are not in the list. Look at them: a folder of documents or scripts for one person needs no book. Say which you left out, and why.
- Before you start, run `codebook check` on the books that exist. A book with `reread` misleads somebody today, one that is missing does not.

Write the books one after another, smallest first. What you learn about the owner's way of working (releases, checks, words) is the same in the next.

## Copies of the same code

Some repositories hold the same code under another name, kept equal by a script or by hand.

- The one where the code is written gets the full book, with a chapter about what is shared, what is not, and how a change reaches the others.
- Each copy gets one or two chapters: what is its own, and, first of all, **that everything else is overwritten and where to change it instead**.
- Read the script before you add a book. One that makes folders equal deletes `.codebook` in the copies, and one that replaces names changes them in the
  text. Leave `.codebook` out of both, and try the script on a copy of the folders.
