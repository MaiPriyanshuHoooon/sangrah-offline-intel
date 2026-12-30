# P8-29 — Drag and drop attachments

**What:** files can be dropped anywhere on the entry form or on an entry's details panel, in both editions. The details panel also got an Attach files button.

## Algorithm
1. `dropTo(entryId, onFiles)` gives an element its three drag handlers; while files are held over it, it gets `data-drop` (dashed outline).
2. On drop, the preload looks up each file's path with `webUtils.getPathForFile`. The page never sees a path and can't make one up.
3. `files:drop` in main checks each path with `canAttach`: a real file of an allowed type.
4. Saved entry: encrypted and attached at once. New entry: remembered like picked files and attached on save.
5. Names that were not taken come back in `refused` and are shown to the user.

## Files changed
| File | Change |
|---|---|
| `src/main/files.ts` | `canAttach` |
| `src/main/index.ts` | `files:drop`, `pick` shared with the file picker |
| `src/preload/index.ts` | `dropFiles` |
| `src/renderer/views/Files.tsx` | `dropTo`, Attach files button in the details panel |
| `src/renderer/views/FormParts.tsx` | form keeps dropped files; each thumbnail is loaded once |
| both `EntryForm.tsx`, `Inspector.tsx` | the drop areas |

## Key function
```ts
export const dropTo = (entryId: number | undefined, onFiles?: (files: PickedFile[]) => void) => ({
  onDragOver: (e: DragEvent<HTMLElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return
    e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; e.currentTarget.dataset.drop = ''
  },
  onDragLeave: (e: DragEvent<HTMLElement>) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) delete e.currentTarget.dataset.drop },
  onDrop: async (e: DragEvent<HTMLElement>) => {
    delete e.currentTarget.dataset.drop
    if (!e.dataTransfer.types.includes('Files')) return
    e.preventDefault()
    const r = await window.api.dropFiles([...e.dataTransfer.files], entryId)
    onFiles?.(r.files)
    if (entryId && r.added) { readFiles(); dispatchEvent(new Event('files')) }
    if (r.refused.length) toast(`Not added: ${r.refused.map((n) => n || 'a file not saved on this computer').join(', ')}. Only photos, PDF, Word and text files can be attached.`)
    else if (entryId && r.added) toast(`${r.added} file${r.added > 1 ? 's' : ''} attached.`)
  }
})
```
`src/renderer/views/Files.tsx:17`

## How to debug
- Nothing happens on drop: check the element has `data-drop` while files are held over it.
- File refused: log `src` in `canAttach` (`src/main/files.ts`). An empty path means the file is not on disk.
- Check: `tests/foundation.test.ts`, entries test (`canAttach`).
