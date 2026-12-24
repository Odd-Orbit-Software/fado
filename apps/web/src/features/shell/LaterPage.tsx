import { PageTitle, uiStyles as ui } from "../../ui/ui.tsx";

/** The pages that this version of the site does not have yet, and what each will hold. */
export const LATER = {
  "/events": { title: "Events", text: "The plans of the family will be here." },
} as const;

/** A page for a place that is not built yet. It says so in plain words. */
export function LaterPage({ title, text }: { title: string; text: string }) {
  return (
    <div className={ui.narrow}>
      <PageTitle>{title}</PageTitle>
      <p className={ui.pageText}>{text} This part of the site is not ready yet.</p>
    </div>
  );
}

/** The page for an address that the site does not have. */
export function NoPage() {
  return (
    <div className={ui.narrow}>
      <PageTitle>This page does not exist</PageTitle>
      <p className={ui.pageText}>Use the menu to go to a page of the site.</p>
    </div>
  );
}
