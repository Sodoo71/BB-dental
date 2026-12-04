"use client";

import Link from "next/link";
import { MoreHorizontal } from "lucide-react";
import { tabBadge, type BadgeKey, type NavTab } from "@/lib/navigation";
import { navIcons } from "./nav-icons";

const href = (id: string) => (id === "dashboard" ? "/erp" : `/erp/${id}`);

/**
 * Mobile bottom navigation: the role's four main tabs plus «Бусад». Badges
 * sit on the icon; the active tab is highlighted. Safe-area aware.
 */
export default function BottomTabBar({
  tabs,
  active,
  metrics,
  moreBadge,
  onSheet,
  onMore,
}: {
  tabs: NavTab[];
  active: string;
  metrics: Partial<Record<BadgeKey, number>>;
  moreBadge: number;
  onSheet: (id: string) => void;
  onMore: () => void;
}) {
  return (
    <nav className="bottom-tab-bar" aria-label="Үндсэн цэс">
      {tabs.slice(0, 4).map((tab) => {
        const Icon = navIcons[tab.icon];
        const count = tabBadge(tab, metrics);
        const isActive =
          tab.kind === "link" ? active === tab.id : tab.items.some((i) => i.id === active);
        const content = (
          <>
            <span className="tab-icon">
              <Icon size={22} aria-hidden="true" />
              {count > 0 && (
                <span className="tab-badge" aria-label={`${count} анхаарах`}>
                  {count > 99 ? "99+" : count}
                </span>
              )}
            </span>
            <span className="tab-label">{tab.label}</span>
          </>
        );
        return tab.kind === "link" ? (
          <Link
            key={tab.id}
            href={href(tab.id)}
            className={isActive ? "is-active" : ""}
            aria-current={isActive ? "page" : undefined}
          >
            {content}
          </Link>
        ) : (
          <button
            key={tab.id}
            type="button"
            className={isActive ? "is-active" : ""}
            aria-haspopup="dialog"
            onClick={() => onSheet(tab.id)}
          >
            {content}
          </button>
        );
      })}
      <button type="button" aria-haspopup="dialog" onClick={onMore}>
        <span className="tab-icon">
          <MoreHorizontal size={22} aria-hidden="true" />
          {moreBadge > 0 && <span className="tab-badge">{moreBadge > 99 ? "99+" : moreBadge}</span>}
        </span>
        <span className="tab-label">Бусад</span>
      </button>
    </nav>
  );
}

export { href as navHref };
