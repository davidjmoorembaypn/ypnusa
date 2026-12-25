# Cerebro social media coach: design

David replied "yes" to the proposed design in chat on 2026-12-24. The free/paid split and the post wording are listed for his approval in the pull request.

## Intent
Loan officers (MLOs) who sign up want to start posting on social media and don't know what to say. Cerebro asks three questions, then hands them a prepared post at a time. Goal: a quick win for new sign-ups, a posting habit, borrowers sent to their own page, and a reason to go paid.

## What they see
- Today: a "Start posting" move, then one prepared post at a time (at most one a day, three a week).
- `/dashboard/social`: three questions (which apps, who to reach, on camera or not), then a 4-week plan of 12 posts, three a week: a buyer or owner tip, a common question or a local topic, and a personal story.
- Each post: wording for each chosen app, a photo or video idea, a 30-second script when they go on camera, and their NMLS and Equal Housing lines added by the server. Copy, edit, "I posted it", "Skip".
- Chat: see the plan, change a post ("make it shorter"), get help answering a comment.

## Rules
- Free: setup and week one (3 posts), at their own pace. Paid: all 12, then a new 12 when those are finished.
- The library is 36 posts in fixed wording (no AI model), so the owner can read every word. Nothing repeats for 36 posts; after that it starts again and says so.
- Post order follows the audience they picked. Changing answers never loses posts already done or edited.
- No rates, payments, percentages, promises, made-up numbers or invented client stories. Personal and local posts have [blanks] for the officer; copying waits until they are filled.
- Every edit, on the page or in chat, passes `checkMarketingCompliance` before it is saved.
- Cerebro never posts for them.

## Non-goals
Automatic posting (needs approval from Meta and LinkedIn), image or video generation, analytics from the social apps, changes to pricing page wording.

## Approaches
1. Fixed library plus chat edits (chosen): readable, compliant, no AI cost per post, matches the weekly posts.
2. AI writes every post: more variety, but a cost per account, unread wording and more failed compliance checks.
3. Only better chat instructions: cheapest, but no plan, no memory and no starting point.
