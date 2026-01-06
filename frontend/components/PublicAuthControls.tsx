import React from "react";
import { SignInButton, UserButton, useUser } from "@clerk/nextjs";

interface PublicAuthMenuItem {
  label: string;
  href: string;
  icon?: React.ReactNode;
}

interface PublicAuthControlsProps {
  signInLabel?: string;
  signInClassName?: string;
  afterSignOutUrl?: string;
  menuItems?: PublicAuthMenuItem[];
}

export default function PublicAuthControls({
  signInLabel = "Sign In",
  signInClassName = "rounded-lg bg-indigo-600 px-5 py-2 text-white hover:bg-indigo-700",
  afterSignOutUrl = "/",
  menuItems = [],
}: PublicAuthControlsProps) {
  const { isSignedIn } = useUser();

  if (isSignedIn) {
    return (
      <UserButton afterSignOutUrl={afterSignOutUrl}>
        {menuItems.length > 0 && (
          <UserButton.MenuItems>
            {menuItems.map(item => (
              <UserButton.Link
                key={item.href}
                label={item.label}
                labelIcon={item.icon}
                href={item.href}
              />
            ))}
          </UserButton.MenuItems>
        )}
      </UserButton>
    );
  }

  return (
    <SignInButton mode="modal">
      <button className={signInClassName}>{signInLabel}</button>
    </SignInButton>
  );
}
