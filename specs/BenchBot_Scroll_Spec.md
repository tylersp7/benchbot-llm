Yep — that “starts at the bottom” thing is usually one of a few culprits (browser scroll restoration, a hash in the URL, an `autoFocus`, or a component calling `scrollIntoView`). Here’s a clean, low-risk fix set you can drop in. Pick the snippet that matches your Next.js setup.

---

# **1\) Force top on load and disable restoration (all pages)**

### **If you use the App Router (`app/`):**

Create a tiny client component and include it in your report page/layout.

// app/(reports)/report/ScrollToTopOnLoad.tsx  
'use client';

import { useEffect } from 'react';  
import { usePathname, useSearchParams } from 'next/navigation';

export default function ScrollToTopOnLoad() {  
  const pathname \= usePathname();  
  const qs \= useSearchParams().toString();

  useEffect(() \=\> {  
    // prevent the browser from restoring scroll from history  
    const prev \= (window.history as any).scrollRestoration;  
    if ('scrollRestoration' in window.history) {  
      window.history.scrollRestoration \= 'manual';  
    }

    // if a hash sneaks in, strip its effect  
    if (location.hash) {  
      history.replaceState(null, '', location.pathname \+ location.search);  
    }

    // scroll to top after layout paints  
    requestAnimationFrame(() \=\> window.scrollTo({ top: 0, left: 0, behavior: 'auto' }));

    return () \=\> {  
      if ('scrollRestoration' in window.history) {  
        window.history.scrollRestoration \= prev || 'auto';  
      }  
    };  
  }, \[pathname, qs\]); // run on route or query change

  return null;  
}

Then mount it on the page that renders the report:

// app/(reports)/report/page.tsx (or the relevant page)  
import ScrollToTopOnLoad from './ScrollToTopOnLoad';

export default function ReportPage() {  
  return (  
    \<\>  
      \<ScrollToTopOnLoad /\>  
      {/\* ...rest of your report UI... \*/}  
    \</\>  
  );  
}

### **If you use the Pages Router (`pages/`):**

Add route-change handling in `_app.tsx`.

// pages/\_app.tsx  
import type { AppProps } from 'next/app';  
import Router from 'next/router';  
import { useEffect } from 'react';

export default function MyApp({ Component, pageProps }: AppProps) {  
  useEffect(() \=\> {  
    // disable native restoration  
    const prev \= (window.history as any).scrollRestoration;  
    if ('scrollRestoration' in window.history) {  
      window.history.scrollRestoration \= 'manual';  
    }

    const onDone \= () \=\> {  
      if (location.hash) {  
        history.replaceState(null, '', location.pathname \+ location.search);  
      }  
      requestAnimationFrame(() \=\> window.scrollTo({ top: 0, left: 0, behavior: 'auto' }));  
    };

    Router.events.on('routeChangeComplete', onDone);  
    // also handle first load  
    onDone();

    return () \=\> {  
      Router.events.off('routeChangeComplete', onDone);  
      if ('scrollRestoration' in window.history) {  
        window.history.scrollRestoration \= prev || 'auto';  
      }  
    };  
  }, \[\]);

  return \<Component {...pageProps} /\>;  
}

---

# **2\) Guard against common auto-scroll triggers**

Add these quick checks to the report page/components:

* **Inputs**: remove `autoFocus` from any input/select on the report page.  
* **Programmatic focus**: make sure no `ref.current?.focus()` runs on mount.  
* **Hidden inputs** (e.g., file upload): don’t focus them; focusing can scroll them into view.  
* **Anchors**: avoid linking to `href="#bottom"` or similar; if you use `Link`, ensure you’re not including accidental hashes.  
* **Router pushes**: when using `router.push(...)`, prefer `{ scroll: true }` (App Router supports it on `<Link scroll />`; Pages Router scrolls by default on new routes).

Example (App Router link):

import Link from 'next/link';  
// ensure scroll is enabled  
\<Link href="/reports" scroll\>  
  Back to Reports  
\</Link\>

---

# **3\) Optional: “settle then scroll” (if charts/images cause late layout shifts)**

If heavy charts/images render *after* mount and shove content, you can re-run the scroll once after the first paint settles:

// add to ScrollToTopOnLoad (App Router version)  
useEffect(() \=\> {  
  const t \= setTimeout(() \=\> window.scrollTo({ top: 0, left: 0, behavior: 'auto' }), 300);  
  return () \=\> clearTimeout(t);  
}, \[pathname, qs\]);

---

# **4\) CSS safety net**

Ensure smooth behavior isn’t fighting you on first paint:

/\* globals.css \*/  
html { scroll-behavior: auto; } /\* avoid smooth scrolling on initial reset \*/

---

## **Quick test checklist**

* Open the report page via a fresh navigation (not back/forward): lands at **top**.  
* Refresh on the report page: still at **top**.  
* Navigate away and back (history restore): stays at **top**.  
* No inputs auto-focus; no components call `scrollIntoView` on mount.

If you want, tell me which router you’re on (App vs Pages) and where your report page lives, and I’ll tailor the exact file paths and imports to your repo layout.

