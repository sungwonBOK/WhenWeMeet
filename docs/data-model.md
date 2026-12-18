# Data Model Draft

> 이 문서는 초기 설계 기록입니다. 현재 기준은 [prd.md](prd.md)입니다.

## User

| Field | Type | Note |
| --- | --- | --- |
| id | string | internal user id |
| kakao_id | string | Kakao account id |
| display_name | string | visible name |
| email | string? | optional |
| created_at | datetime | signup time |

## EventPoll

| Field | Type | Note |
| --- | --- | --- |
| id | string | poll id |
| title | string | appointment title |
| description | string? | optional |
| host_user_id | string | User.id |
| event_type | string? | friend, team, club, couple, family, etc |
| expected_count | number | host-entered baseline headcount |
| status | string | voting, confirmed, cancelled |
| results_visibility | string | public_to_participants |
| share_slug | string | public link id |
| confirmed_option_id | string? | selected option |
| created_at | datetime | created time |
| updated_at | datetime | updated time |

## EventOption

| Field | Type | Note |
| --- | --- | --- |
| id | string | option id |
| poll_id | string | EventPoll.id |
| starts_at | datetime | required |
| ends_at | datetime | defaults to starts_at + 1 hour |
| label | string? | e.g. 토요일 저녁 |
| sort_order | number | display order |

## ParticipantSlot

| Field | Type | Note |
| --- | --- | --- |
| id | string | participant slot id |
| poll_id | string | EventPoll.id |
| user_id | string? | Kakao-authenticated user who claimed this slot |
| display_name | string? | host-entered or participant-entered display name |
| source | string | host_entered, empty_slot, self_created |
| claim_status | string | unclaimed, claimed |
| slot_order | number | display order |
| created_at | datetime | slot creation time |
| claimed_at | datetime? | claim time |
| released_at | datetime? | most recent release time |

## Vote

| Field | Type | Note |
| --- | --- | --- |
| id | string | vote id |
| poll_id | string | EventPoll.id |
| option_id | string | EventOption.id |
| participant_slot_id | string | ParticipantSlot.id |
| voter_user_id | string | User.id, used for ownership checks |
| status | string | available, maybe, unavailable |
| updated_at | datetime | last edit time |

## Participant Slot Rules

- If `expected_count=6` and the host enters four names, create four `host_entered` slots and two `empty_slot` slots.
- `expected_count` is a baseline, not a hard cap.
- Participants beyond `expected_count` are allowed as `self_created` slots.
- Host-entered and empty slots start as `claim_status=unclaimed`, `user_id=null`.
- A logged-in participant can claim one unclaimed slot.
- A logged-in participant can release their own claimed slot.
- A logged-in participant can move from their current slot to another unclaimed slot.
- The host can release or reassign any slot.
- One `user_id` should not own multiple participant slots in the same poll unless a future proxy-vote feature is explicitly added.

## ConfirmedEventDetail

| Field | Type | Note |
| --- | --- | --- |
| id | string | event detail id |
| poll_id | string | EventPoll.id |
| location | string? | text location |
| location_url | string? | map url |
| notice | string? | host notice |
| checklist | json | lightweight checklist |
| updated_at | datetime | last edit time |

