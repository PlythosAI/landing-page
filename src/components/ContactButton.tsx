"use client";

import { useState } from "react";

// The address is kept out of the HTML and out of the bundle as a ready-made string, so scrapers
// do not find it. It is put together only when someone presses the button.
// [local part, domain, top-level domain], each written backwards.
const PARTS = ["uitnerual", "iasohtylp", "moc"];

function contactAddress() {
  const [user, domain, tld] = PARTS.map((part) => [...part].reverse().join(""));
  return `${user}@${domain}.${tld}`;
}

export default function ContactButton() {
  const [address, setAddress] = useState<string | null>(null);

  function openEmail() {
    const email = contactAddress();
    setAddress(email);
    // Open the visitor's email app with a real link click, which is more reliable than setting
    // window.location. If no email app is set up, the address shown below is the way through.
    const link = document.createElement("a");
    link.href = `mailto:${email}`;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  return (
    <>
      <button type="button" className="contact-button" onClick={openEmail}>
        Get in touch
        <svg aria-hidden="true" viewBox="0 0 11 11">
          <path d="M2 9 L9 2 M3.5 2 H9 V7.5" />
        </svg>
      </button>
      <p className="contact-note" aria-live="polite">
        {address && (
          <>
            Or write to us at <a href={`mailto:${address}`}>{address}</a>
          </>
        )}
      </p>
    </>
  );
}
