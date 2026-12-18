"use client";

import { MessagePage } from "@/components/MessagePage";

// Never show `error`: messages from server errors can contain internal details.
export default function AppError({ retry }: { retry: () => void }) {
  return (
    <MessagePage title="Something went wrong" action={{ label: "Try again", onClick: retry }}>
      We couldn&apos;t load this page. Your saved work is safe.
    </MessagePage>
  );
}
