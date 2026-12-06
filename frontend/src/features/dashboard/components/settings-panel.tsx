"use client";
import { useState } from "react";
import { KeyRound, Pencil, ShieldCheck, UserRound } from "lucide-react";
import { request, type Session } from "@/lib/api";
import { PasswordField } from "@/features/auth/components/password-field";
import { QuestPreferencesPanel } from "@/features/tutorial/components/quest-preferences";
import { ResourceDialog, type DialogSpec } from "./resource-dialog";
import { initials } from "./workspace-identity";
import "../styles/workspace-management.css";

export function SettingsPanel({
  session,
  onProfile,
  onSignedOut,
  showIdentity = true,
}: {
  session: Session;
  onProfile: (session: Session) => void;
  onSignedOut: () => void;
  showIdentity?: boolean;
}) {
  const [dialog, setDialog] = useState<DialogSpec | null>(null);
  function profile() {
    setDialog({
      title: "Edit profile",
      description: "Your display name is visible in your workspace.",
      submitLabel: "Save profile",
      fields: (
        <label>
          Full name
          <input
            name="name"
            defaultValue={session.name}
            required
            maxLength={120}
            autoComplete="name"
          />
        </label>
      ),
      submit: async (data) =>
        onProfile(
          await request<Session>("/auth/profile", undefined, "PATCH", { name: data.get("name") }),
        ),
    });
  }
  function password() {
    setDialog({
      title: "Change password",
      description:
        "Use at least 8 characters. Changing your password signs you out on all devices.",
      submitLabel: "Change password",
      fields: (
        <>
          <PasswordField
            label="Current password"
            name="currentPassword"
            autoComplete="current-password"
          />
          <PasswordField
            label="New password"
            name="newPassword"
            autoComplete="new-password"
            minLength={8}
            maxLength={72}
          />
          <PasswordField
            label="Confirm new password"
            name="confirm"
            autoComplete="new-password"
            minLength={8}
          />
        </>
      ),
      submit: async (data) => {
        if (data.get("newPassword") !== data.get("confirm"))
          throw new Error("The new passwords do not match.");
        await request("/auth/password", undefined, "POST", {
          currentPassword: data.get("currentPassword"),
          newPassword: data.get("newPassword"),
        });
        onSignedOut();
      },
    });
  }
  return (
    <div className="workspace-management">
      {showIdentity && (
        <header className="settings-identity spice-banner" data-motion="enter">
          <div className="workspace-person">
            <span className="workspace-avatar" aria-hidden="true">
              {initials(session.name)}
            </span>
            <div>
              <span className="workspace-status">{session.role.toLowerCase()}</span>
              <h2>{session.name}</h2>
            </div>
          </div>
        </header>
      )}
      <div className="settings-sections">
        <section
          className="panel workspace-card settings-card"
          aria-labelledby="settings-profile"
          data-motion="enter"
        >
          <span className="workspace-card-icon">
            <UserRound size={23} aria-hidden="true" />
          </span>
          <div>
            <h2 id="settings-profile">Personal profile</h2>
            <p>Update the name shown to your team in the workspace.</p>
          </div>
          <dl className="settings-detail">
            <dt>Display name</dt>
            <dd>{session.name}</dd>
          </dl>
          <button type="button" className="secondary" onClick={profile}>
            <Pencil size={16} aria-hidden="true" /> Edit profile
          </button>
        </section>
        <section
          className="panel workspace-card settings-card"
          aria-labelledby="settings-security"
          data-motion="enter"
        >
          <span className="workspace-card-icon">
            <ShieldCheck size={23} aria-hidden="true" />
          </span>
          <div>
            <h2 id="settings-security">Sign-in &amp; security</h2>
            <p>Manage the password for your Spice Route account.</p>
          </div>
          <dl className="settings-detail">
            <dt>Password</dt>
            <dd>Updating it signs you out on all devices.</dd>
          </dl>
          <button type="button" className="secondary" onClick={password}>
            <KeyRound size={16} aria-hidden="true" /> Change password
          </button>
        </section>
      </div>
      <QuestPreferencesPanel />
      {dialog && <ResourceDialog spec={dialog} close={() => setDialog(null)} />}
    </div>
  );
}
