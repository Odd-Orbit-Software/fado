import { PageTitle, uiStyles as ui } from "../../ui/ui.tsx";

/** The page for an address that the site does not have. */
export function NoPage() {
  return (
    <div className={ui.narrow}>
      <PageTitle>This page does not exist</PageTitle>
      <p className={ui.pageText}>Use the menu to go to a page of the site.</p>
    </div>
  );
}
