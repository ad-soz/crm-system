---
inclusion: always
---

# UI rules

## Dialog sizes

- Every data entry pop-up dialog is 80% of the screen's width and height, measured live, so it follows the window as it is resized. This is the default for `Dialog` in `client/src/components/ui/dialog.tsx` (`size="form"`); don't override it for a dialog that has a form in it.
- **Confirmation dialogs** are dialogs with no data entry: confirmations ("Delete …?", "Reset password?"), messages such as a new temporary password, and read-only views such as a contact's full note. They use `size="confirmation"` and stay small.
- Don't put a fixed-width wrapper (for example `max-w-sm`) inside a data entry dialog. Let the form use the dialog's width.
