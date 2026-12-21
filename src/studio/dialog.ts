// The Studio's one question dialog, Home Assistant's own, for what cannot be undone.

export interface Question {
  title: string;
  text: string;
  /** The button that goes ahead, such as "Delete". */
  yes: string;
  /** Whether going ahead loses something: the button is drawn as a warning. */
  danger?: boolean;
}

/** Asks in Home Assistant's dialog; whether the person went ahead. Escape or Cancel is no. */
export function ask(question: Question): Promise<boolean> {
  return new Promise((resolve) => {
    let answer = false;
    const dialog = document.createElement("ha-dialog") as HTMLElement & {
      open: boolean;
      headerTitle: string;
      width: string;
    };
    dialog.headerTitle = question.title;
    dialog.width = "small";
    const text = document.createElement("p");
    text.textContent = question.text;
    text.style.margin = "0";
    const footer = document.createElement("ha-dialog-footer");
    footer.slot = "footer";
    const cancel = document.createElement("ha-button");
    cancel.slot = "secondaryAction";
    cancel.setAttribute("appearance", "plain");
    cancel.textContent = "Cancel";
    const yes = document.createElement("ha-button");
    yes.slot = "primaryAction";
    if (question.danger) yes.setAttribute("variant", "danger");
    yes.textContent = question.yes;
    cancel.addEventListener("click", () => (dialog.open = false));
    yes.addEventListener("click", () => {
      answer = true;
      dialog.open = false;
    });
    footer.append(cancel, yes);
    dialog.append(text, footer);
    dialog.addEventListener("closed", () => {
      dialog.remove();
      resolve(answer);
    });
    document.body.append(dialog);
    dialog.open = true;
  });
}
