import { Github, Rss, Send } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

interface Social {
  /** Human-facing platform name, used as the visible label. */
  label: string;
  /** Platform-agnostic account id, shown next to the label so a reader knows which account to open. */
  handle: string;
  href: string;
  icon: LucideIcon;
  /** What this channel is actually for — a bare icon says nothing about whether a DM is welcome. */
  blurb: string;
}

/**
 * Where to find the author, in one place. Consumed by the footer and the
 * contact dialog so the two never drift apart — a handle changed in one place
 * used to leave the other pointing at a dead account.
 *
 * Order is intentional: code first (most traffic), then the two federated
 * timelines. `rel="me"` on the outbound links is what Mastodon and Bluesky use
 * to verify the account belongs to this site.
 */
export const SOCIALS: Social[] = [
  {
    label: 'GitHub',
    handle: '@anxng',
    href: 'https://github.com/anxng',
    icon: Github,
    blurb: 'code, issues, dotfiles',
  },
  {
    label: 'Bluesky',
    handle: '@anxng.bsky.social',
    href: 'https://bsky.app/profile/anxng.bsky.social',
    icon: Send,
    blurb: 'quick replies, short notes',
  },
  {
    label: 'Mastodon',
    handle: '@anxng',
    href: 'https://mastodon.social/@anxng',
    icon: Rss,
    blurb: 'longer posts, no algorithm',
  },
];
