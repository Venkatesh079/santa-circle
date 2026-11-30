"use client";

import { useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { unstable_rethrow } from "next/navigation";
import { resetParticipantDraw } from "@/app/actions";
import { Button } from "./ui/button";

export function ParticipantDrawReset({ participantId, name, revision }: { participantId: string; name: string; revision: number }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  return <div className="participant-reset">
    <Button type="button" size="sm" variant="outline" onClick={() => { setError(""); setSuccess(""); dialog.current?.showModal(); }}>Reset draw</Button>
    {success && <p className="hint" role="status">{success}</p>}
    <dialog ref={dialog} className="wishlist-dialog" aria-labelledby={titleId} onCancel={event => { if (pending) event.preventDefault(); }}>
      <h2 id={titleId}>Reset {name}’s draw?</h2>
      <p>This assigns {name} a different recipient by swapping with a participant whose draw is marked No. Both participants must draw again. Other matches stay the same. If no safe swap is available, nothing changes.</p>
      <p>Tell {name} to disregard their previous match before continuing. This app does not send notifications. Earlier views from before draw tracking began may still be marked No.</p>
      <form className="form-stack" onSubmit={event => {
        event.preventDefault(); if (pending) return;
        const form = event.currentTarget;
        const fd = new FormData(form);
        fd.set("participantId", participantId); fd.set("revision", String(revision));
        setError("");
        startTransition(async () => {
          try {
            const result = await resetParticipantDraw(fd);
            const password = form.elements.namedItem("password") as HTMLInputElement;
            password.value = "";
            if (result.error) setError(result.error);
            else {
              form.reset(); dialog.current?.close();
              setSuccess(`Draw reset. ${name} and ${result.affectedName} must draw again.`);
              router.replace("/dashboard?saved=person-draw-reset"); router.refresh();
            }
          } catch (cause) { unstable_rethrow(cause); setError("Could not confirm the reset. Refresh the dashboard before trying again."); }
        });
      }}>
        <label>Reason<textarea name="reason" required minLength={10} maxLength={500} rows={3} disabled={pending} /></label>
        <label>Administrator password<input name="password" type="password" required maxLength={72} autoComplete="current-password" disabled={pending} /></label>
        <label className="reset-acknowledgement"><input type="checkbox" name="confirmed" value="yes" required disabled={pending} />I have informed {name} and authorize changing both matches.</label>
        {error && <p className="notice error" role="alert">{error}</p>}
        <div className="actions"><Button type="submit" disabled={pending}>{pending ? "Resetting…" : "Assign a different recipient"}</Button><Button type="button" variant="outline" disabled={pending} onClick={formCancel}>Cancel</Button></div>
      </form>
    </dialog>
  </div>;
  function formCancel() { dialog.current?.querySelector("form")?.reset(); dialog.current?.close(); }
}
