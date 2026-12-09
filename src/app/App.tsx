import { EmeHomePage } from "../features/eme/EmeHomePage";
import { AppUpdateNotice } from "../shared/components/AppUpdateNotice";
import { DialogHost } from "../shared/components/DialogHost";

export function App() {
  return (
    <>
      <EmeHomePage />
      <AppUpdateNotice />
      <DialogHost />
    </>
  );
}
