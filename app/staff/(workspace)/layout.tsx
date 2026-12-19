import { chatGPTSignOutPath } from "@/app/chatgpt-auth";
import { requireViewer } from "@/lib/viewer";
import { Shell } from "@/components/shell";
export const dynamic = "force-dynamic";
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Shell signOut={chatGPTSignOutPath("/")} viewer={await requireViewer()}>
      {children}
    </Shell>
  );
}
