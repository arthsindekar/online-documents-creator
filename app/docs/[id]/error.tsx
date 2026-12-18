"use client";

import { MessagePage } from "@/components/MessagePage";

export default function DocumentError({ retry }: { retry: () => void }) {
  return (
    <MessagePage title="Couldn't load this document" action={{ label: "Try again", onClick: retry }}>
      Something went wrong on our side. Your saved work is safe.
    </MessagePage>
  );
}
