import React from 'react';
import { SOCIALS } from '../data/socials';
import { Sharingan } from './Sharingan';

export const Footer: React.FC = () => (
  <footer className="mt-16 border-t border-border">
    <div className="container flex flex-col items-center justify-between gap-4 py-8 sm:flex-row">
      <div className="flex items-center gap-2.5">
        <Sharingan size={24} className="shrink-0" />
        <div>
          <p className="font-display text-display-sm text-fg">anxng</p>
          <p className="mt-0.5 font-mono text-caption text-fg-subtle">
            keyboard-first notes on software and systems
          </p>
        </div>
      </div>

      <ul className="flex items-center gap-1">
        {SOCIALS.map(({ label, href, icon: Icon }) => (
          <li key={label}>
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer me"
              aria-label={label}
              className="grid h-9 w-9 place-items-center rounded-md border border-transparent text-fg-muted transition-colors duration-150 hover:border-border hover:bg-elevated hover:text-accent"
            >
              <Icon size={16} aria-hidden="true" />
            </a>
          </li>
        ))}
      </ul>
    </div>

    <div className="container pb-10">
      <p className="font-mono text-caption text-fg-subtle">
        © {new Date().getFullYear()} anxng
      </p>
    </div>
  </footer>
);
