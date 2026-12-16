# Zetheta UI Design System & Component Catalog

**Design System Phase**: Phase 2 — Complete Premium Warm-Tone UI/UX Redesign  
**Platform**: Zetheta — Distributed Candidate Evaluation Platform

---

## 1. Design Direction & Principles

- **Aesthetic**: Warm, elegant, minimal, modern SaaS, calm, trustworthy, and enterprise-grade.
- **Tone**: Focused on distraction-free technical assessment and professional recruitment analytics.
- **Visual Restraint**: Strictly avoids neon colors, dark dashboards, heavy gradients, excessive glassmorphism, and cluttered layouts.
- **Borders & Shadows**: Employs refined 1px subtle borders (`#E4D8CB`, `#EDE4D8`) with soft ambient drop-shadows rather than aggressive dark elevation.

---

## 2. Color System & Semantic Tokens

| Token Name | Value | Purpose |
| :--- | :--- | :--- |
| `Background` | `#F8F5EF` | Primary app canvas; warm off-white cream tone |
| `Surface` | `#FFFFFF` | Primary card and navigation background |
| `Secondary Surface` | `#F2ECE3` | Subtle contrast background for inputs, badges, and headers |
| `Border` | `#E4D8CB` | Main structural border token |
| `Subtle Border` | `#EDE4D8` | Divider lines and minor borders |
| `Primary` | `#865746` | Brand accent and primary interactive buttons (terracotta) |
| `Primary Hover` | `#704435` | Hover state for primary actions |
| `Accent` | `#C8A77F` | Warm sand/gold highlight token |
| `Heading` | `#302B28` | Deep warm charcoal for headings and high-emphasis typography |
| `Body Text` | `#625B55` | Neutral warm slate for readable body copy |
| `Muted Text` | `#81786F` | Subtitles, labels, and secondary metadata |
| `Success` | `#46765B` | Semantic green for evaluated status and pass indicators |
| `Warning` | `#AD772F` | Semantic amber for attempted / in-progress states |
| `Danger` | `#B95149` | Semantic terracotta/red for errors, DLQ failures, and alerts |

---

## 3. Typography Hierarchy

- **Heading Font**: `Plus Jakarta Sans`, system-ui, sans-serif
  - `H1`: 28–36px, `font-bold` / `font-extrabold`, -0.02em tracking
  - `H2`: 20–24px, `font-bold`, -0.015em tracking
  - `H3`: 16–18px, `font-semibold`
- **Body Font**: `Inter`, `Source Sans 3`, system-ui, sans-serif
  - Body: 14px, `leading-relaxed`, color: `#625B55`
  - Small / Metadata: 12px, `leading-normal`, color: `#81786F`
  - Code / Identifiers: 11px font-mono, `#302B28` with `#F2ECE3` pill background

---

## 4. Reusable Shared Components (`packages/ui`)

All 25 required components are built inside `@zetheta/ui`:

1. `AppShell`: Responsive container with optional page header, actions slot, and responsive padding.
2. `NavigationBar`: Top navigation bar with brand badge, title, links, and user session menu.
3. `Sidebar`: Collapsible warm navigation sidebar for complex desktop views.
4. `Button`: Variants (`primary`, `secondary`, `accent`, `outline`, `ghost`, `danger`) and sizes (`sm`, `md`, `lg`) with loading spinner and disabled states.
5. `Input`: Accessible input with label, helper text, and validation error messages.
6. `PasswordInput`: Input with toggleable eye icon for password visibility and accessible `aria-pressed`.
7. `Select`: Custom-styled dropdown matching warm surface and border tokens.
8. `Card`: Elevated content container with subtle borders, padding options, and header/footer slots.
9. `Badge`: Semantic status pills (`neutral`, `info`, `success`, `warning`, `danger`).
10. `Modal`: Accessible dialog modal with backdrop blur, keyboard ESC close, and focus management.
11. `Alert`: Semantic alert banner with icon and optional dismiss button.
12. `Toast`: Transient bottom-right notification toast.
13. `Skeleton`: Shimmer placeholder for async data loading.
14. `EmptyState`: Clean container with warm illustrated icon, title, description, and action button.
15. `LoadingIndicator`: Animated spinner with customizable text and sizes.
16. `ProgressBar`: Visual progress bar with animated fill and percentage labels.
17. `StatusIndicator`: Live connection status dot with ping pulse animation.
18. `Table`: Responsive table with warm header, hoverable rows, and horizontal scroll safety.
19. `Pagination`: Page navigation controls with item range summary and Prev/Next buttons.
20. `ConfirmationDialog`: Specialized modal for high-impact actions (assessment submission, DLQ replay).
21. `UserAvatar`: Candidate/employer initials avatar on warm accent background.
22. `QuestionCard`: Assessment question display card with keyboard-accessible radio options.
23. `AssessmentNavigator`: Interactive question palette grid showing answered, current, and unanswered items.
24. `MetricCard`: Large numerical metric display with percentage badge and visual progress bar.
25. `SectionHeader`: Section title with description and action buttons.

---

## 5. Application Architecture & User Experience

### Candidate Portal (`apps/candidate-portal`)
- **Landing / Welcome**: Hero section with headline *"Your next opportunity starts here"*, 3-step evaluation process cards, and fast navigation to Sign In or Create Account.
- **Registration**: Full name, email, password strength hint, confirm password matching check, inline validation, and loading feedback.
- **Login**: Centered card with password visibility toggle, clear error alerts, and account creation links.
- **Candidate Dashboard**: Welcome banner, active candidate profile, assessment overview cards, rules checklist, and single-use transition button.
- **Transition Handoff**: Dedicated loading modal explaining transition token generation and atomic handoff to the Assessment Engine.

### Assessment Engine (`apps/assessment-engine`)
- **Header**: Slim branded bar with real-time question counter, progress percentage, and session status badge.
- **Instructions Screen**: Overview, question count, scoring policy, rules, and "Begin Assessment" CTA.
- **Question Interface**: Single question focus, readable question typography, rich selectable option cards, keyboard shortcuts (`1-4`, `←`, `→`), and clear selection action.
- **Question Navigator**: Palette grid displaying answered vs unanswered questions with instant jumping.
- **Confirmation Modal**: Prevents accidental submits and warns if unanswered questions remain.
- **Submission Success Screen**: Celebratory checkmark, submission ID, application ID, completion timestamp, and portal return link.

### Employer Dashboard (`apps/employer-dashboard`)
- **Navigation**: Tabbed view switching between Candidates, Real-Time Live Feed, and Dead-Letter Queue.
- **Overview Metrics**: Total Candidates, Applied, Attempted, Evaluated, and Evaluation Completion Rate.
- **Candidate Table**: Search by name/email, status filtering, score sorting, candidate detail modal, and pagination.
- **Real-Time Live Feed**: Socket.IO connection status indicator with live submissions, completions, and status changes.
- **DLQ Management**: Table of failed jobs, individual job replay with confirmation dialog, and "Replay All" batch action.

