# Architecture Draft

> 이 문서는 초기 설계 기록입니다. 현재 기준은 [prd.md](prd.md)입니다.

## Initial Stack

- Web: Next.js + TypeScript
- Styling: plain CSS modules/global CSS at first
- Auth: Kakao OAuth for hosts and voting participants
- Database: PostgreSQL
- Deployment: undecided

## Auth Boundary

The host owns poll creation, confirmation, post-confirmation edits, and participant slot administration.

Participants do not install an app, but they must authenticate with Kakao before submitting or editing a vote. Their Kakao-backed `user_id` is linked to one participant slot per poll.

## Participant Slot Model

Participant identity should be represented as a slot, not only as a free-text name.

- `host_entered`: a named slot created by the host.
- `empty_slot`: an unnamed slot created from the gap between expected headcount and host-entered names.
- `self_created`: a slot created by a participant after opening the link.

The expected headcount is not a capacity limit. If more users join, keep their `self_created` slots and show the over-capacity state in results.

Both the host and the slot owner can release a claim. The slot owner can reassign themselves to another unclaimed slot. Host-level reassignment can resolve wrong claims.

## Kakao Integration Strategy

MVP should avoid relying on KakaoTalk chatroom member APIs. If official integration becomes viable later, it can replace or augment host-entered participant names.

Recommended MVP sharing order:

1. Copy share text/link.
2. Use mobile Web Share API where available.
3. Add Kakao Share SDK after the core flow works.

## Privacy Defaults

- Collect the minimum needed data: Kakao id, poll info, participant names, votes.
- Avoid storing phone numbers in MVP.
- Add host-controlled poll deletion before public beta.
- Consider automatic cleanup for inactive polls after a retention period.

