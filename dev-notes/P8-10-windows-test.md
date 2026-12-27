# P8-10 — Windows installer, tested on a VM

**What:** the police installer from GitHub Actions, installed and used on Windows 11.

## Algorithm
1. Install by clicking through the installer; the app starts from the finish page.
2. Create the password, load the sample data, open every screen, save an entry with a known vehicle.
3. Save a PDF, an Excel file and a backup through the Windows dialogs.
4. Add an entry, restore the backup, check that the entry is gone and the old 16 are back.
5. Lock, try a wrong password, sign in.
6. Uninstall, install again, sign in: the register is unchanged.

## Files changed
| File | Change |
|---|---|
| `build/police.cjs` | installer settings (no change needed after the test) |

## Results
| Check | Result |
|---|---|
| Installs beside the army edition | yes, own folder, shortcuts and register |
| Install time | about 95 s on the VM |
| Uninstall keeps the register and the maps | yes |
| Outside network request | blocked |

## How to debug
- The VM is Windows 11 ARM running the 64-bit Intel build under emulation, so the map takes a few seconds to draw there.
- Not tested: Windows 10, the SmartScreen page, updating from an older version number, loading station limits from a file.
