import { OfficerPageChat } from "@/components/assistant/officer-page-chat";
import type { Lang } from "@/lib/lang";
import { officerChatContext } from "@/lib/live-chat";
import type { PublicOfficerPage } from "@/lib/officer-profile";

/**
 * On a claimed ZIP code page: Cerebro answering as that loan officer's assistant. The page already
 * says who they are and carries their page data (zip-officer-section.tsx). Nothing shows for a ZIP
 * code nobody holds.
 */
export function ZipOwnerChat({ owner, lang }: { owner: PublicOfficerPage | null; lang?: Lang }) {
  const chat = owner ? officerChatContext(owner.slug) : null;
  if (!chat) return null;
  return (
    <div data-officer-chat className="mx-auto max-w-3xl px-6 pt-12">
      <OfficerPageChat officerSlug={chat.slug} officerFirstName={chat.firstName} disclosures={chat.disclosures} pageLang={lang} />
    </div>
  );
}
