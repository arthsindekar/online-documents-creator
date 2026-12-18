import { MessagePage } from "@/components/MessagePage";

export function AccessDenied() {
  return (
    <MessagePage code="403" title="You don't have access to this document">
      Ask the owner to share it with you, then open the link again.
    </MessagePage>
  );
}
