import { MessagePage } from "@/components/MessagePage";

export default function DocumentNotFound() {
  return (
    <MessagePage code="404" title="Document not found">
      It may have been deleted, or the link is wrong.
    </MessagePage>
  );
}
