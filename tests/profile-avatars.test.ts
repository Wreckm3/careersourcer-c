import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import { adultAvatarEligible, avatarImageType, avatarInitials, avatarPath, validateAvatarFile, makeAvatar, AVATAR_SOURCE_LIMIT } from "../src/lib/profile/avatarImage.ts";

test("only eligible adult accounts may upload profile photos", () => {
  assert.equal(adultAvatarEligible({ onboarding_status: "adult_eligible" }), true);
  for (const status of ["teen_eligible", "age_declaration_required", "additional_verification_required", "minimum_age_not_met"]) {
    assert.equal(adultAvatarEligible({ onboarding_status: status }), false);
  }
  assert.equal(adultAvatarEligible(null), false);
  assert.equal(avatarPath("abc"), "abc/avatar.jpg");
  assert.equal(avatarInitials("@Parker"), "PA");
  assert.equal(avatarInitials(""), "?");
});

test("validate JPEG, PNG and WebP by bytes, not mobile picker filename or MIME", async () => {
  assert.equal(avatarImageType(new Uint8Array([255,216,255])), "image/jpeg");
  assert.equal(avatarImageType(new Uint8Array([137,80,78,71,13,10,26,10])), "image/png");
  assert.equal(avatarImageType(new TextEncoder().encode("RIFF0000WEBP")), "image/webp");
  assert.equal(avatarImageType(new TextEncoder().encode("<svg/>")), null);
  await validateAvatarFile(new File([new Uint8Array([255,216,255])], "gallery-image", { type: "" }));
  await assert.rejects(validateAvatarFile(new File(["forged"], "fake.jpg", { type: "image/jpeg" })), /JPEG, PNG or WebP/);
  await assert.rejects(validateAvatarFile(new File([new Uint8Array(AVATAR_SOURCE_LIMIT+1)], "large.jpg")), /10 MB/);
});

test("re-encodes a centered, zoomed square JPEG without uploading source bytes", async () => {
  const originalImage = globalThis.Image;
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;
  let revoked = false;
  let draw: unknown[] = [];
  const canvas = {
    width: 0, height: 0,
    getContext: () => ({ fillStyle: "", fillRect() {}, drawImage(...args: unknown[]) { draw = args; } }),
    toBlob(callback: (blob: Blob) => void, type: string) { callback(new Blob(["jpeg"], { type })); },
  };
  class FakeImage {
    naturalWidth = 800;
    naturalHeight = 600;
    onload?: () => void;
    set src(_value: string) { this.onload?.(); }
  }
  try {
    globalThis.Image = FakeImage as unknown as typeof Image;
    Object.defineProperty(globalThis, "document", { configurable: true, value: { createElement: () => canvas } });
    URL.createObjectURL = () => "blob:test";
    URL.revokeObjectURL = () => { revoked = true; };
    const result = await makeAvatar(new File([new Uint8Array([255,216,255])], "gallery"), 2);
    assert.equal(result.type, "image/jpeg");
    assert.equal(canvas.width, 320);
    assert.equal(canvas.height, 320);
    assert.deepEqual(draw.slice(1), [250,150,300,300,0,0,320,320]);
    assert.equal(revoked, true);
  } finally {
    globalThis.Image = originalImage;
    if (originalDocument) Object.defineProperty(globalThis, "document", originalDocument);
    else Reflect.deleteProperty(globalThis, "document");
    URL.createObjectURL = originalCreate;
    URL.revokeObjectURL = originalRevoke;
  }
});

test("private storage policies pin the object path, adult eligibility and active shared teams", () => {
  const files = readdirSync(new URL("../supabase/migrations/", import.meta.url));
  const filename = files.find(name => name.endsWith("_learner_avatars.sql"));
  assert.ok(filename);
  const sql = readFileSync(new URL("../supabase/migrations/" + filename, import.meta.url), "utf8");
  assert.match(sql, /'learner-avatars', 'learner-avatars', false, 262144, array\['image\/jpeg'\]/);
  assert.match(sql, /for select to authenticated[\s\S]*peer.status = 'active'[\s\S]*public.is_active_team_member\(peer.team_id\)/i);
  assert.equal((sql.match(/= 'adult_eligible'/g) ?? []).length, 4);
  assert.equal((sql.match(/name = \(select auth.uid\(\)\)::text \|\| '\/avatar.jpg'/g) ?? []).length, 5);
  assert.doesNotMatch(sql, /on public\.profiles|for select to anon/i);
  const deletion = sql.slice(sql.indexOf("create policy learner_avatars_delete"));
  assert.doesNotMatch(deletion, /adult_eligible/);
});

test("workspace uses scoped private downloads, initial fallbacks and formatted Atlas messages", () => {
  const hook = readFileSync(new URL("../src/hooks/useMemberAvatars.ts", import.meta.url), "utf8");
  assert.match(hook, /\.download\(avatarPath\(id\)\)/);
  assert.match(hook, /state.key === key/);
  assert.match(hook, /URL.revokeObjectURL/);
  assert.doesNotMatch(hook, /getPublicUrl|createSignedUrl/);
  const chat = readFileSync(new URL("../src/components/collaboration/CollaborationChat.tsx", import.meta.url), "utf8");
  assert.match(chat, /<ReactMarkdown skipHtml allowedElements=/);
  assert.match(chat, /<MemberAvatar label=\{author\}/);
  assert.match(chat, /This uses your own Pro credits/);
  const workspace = readFileSync(new URL("../src/pages/CollaborationWorkspace.tsx", import.meta.url), "utf8");
  assert.match(workspace, /!!teamData.joinRequests.length &&/);
  assert.doesNotMatch(workspace, /No pending requests\./);
  assert.match(workspace, /group information/i);
});
