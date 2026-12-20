# Discussions

A discussion is a running list of messages about one record, such as a feature, a project or a person. Everyone who sees the record reads its discussion and can write in it.

## What to Know First

- **Which records:** features, activities, projects, proposals, customers, milestones, releases, schedules, people and planned hires each have a discussion.
- **Who reads it:** whoever sees the record. A person's or a planned hire's discussion also needs the class Person discussions are in, Personal at first; a planned hire's needs the hiring plan too. See [Data classes](data-classes.md).
- **Posting:** a message is posted at once, with no draft and no approval.
- **New messages:** a message someone else posted since you last opened the discussion is new to you.

## Reading a Discussion

1. Open the record's details.
2. Find **Discussion**, the last row under **Details**. It says how many messages there are, such as "8 messages", or **None**. While some are new to you, it's in the link colour.
3. Select the row. The discussion opens in a panel under the details, scrolled to the newest message.
4. Select **Show earlier messages** to read older ones. It's at the top, or at the bottom when the newest messages come first.

Opening the discussion marks its messages read, so the row's count turns plain.

The page's address keeps the discussion open, so reloading the page, or sharing its link, opens it again. The browser's Back closes it, unless you're writing a message.

Each message shows who wrote it and when. A message changed after it was posted says "edited". A deleted message reads "Message deleted" in its place.

Messages run oldest first. To read the newest first in every discussion, open the account menu at the top right and choose **Newest first** under **Messages**. Fathom keeps the choice with your account, so it follows you to any browser.

## Writing a Message

1. Open the discussion.
2. Select **Add message** at the bottom of its panel, or at the top when the newest messages come first.
3. Type your message. The toolbar adds bold, lists, links and the like, or select **Markdown** to type Markdown.
4. Select **Post**, or press Cmd+Enter on a Mac or Ctrl+Enter elsewhere.

The message shows with the newest, and the editor closes. Select **Cancel** to stop writing; if you've typed anything, Fathom asks before it's lost.

Every message posted is kept in the [change history](change-history.md), seen only by those who read the discussion.

You're done when your message is the newest in the discussion.

## Editing or Deleting Your Message

Only your own messages can be edited or deleted. The words they had stay in the [change history](change-history.md).

To edit a message:

1. Select the **⋯** at the right of your message.
2. Select **Edit message**.
3. Change the words.
4. Select **Save**, or press Cmd+Enter on a Mac or Ctrl+Enter elsewhere. The message then says "edited".

To delete a message:

1. Select the **⋯** at the right of your message.
2. Select **Delete message…**.
3. Select **Delete**. The message reads "Message deleted" in its place.

To take a change back, select **Undo** in the notification after a deletion, or press Cmd+Z on a Mac or Ctrl+Z elsewhere, which also takes back an edit.

You're done when the message reads as you changed it.

## Mentioning Someone

A mention names someone in a message, so they can tell it's meant for them. They find it on [Mentions](mentions.md). You can mention anyone who reads the discussion.

1. While writing a message, type **@**. A list of people who read the discussion opens, each name with its role under it. It shows up to 10 of them, and never you.
2. Type the start of any word in a name, such as `lead` for Feature Lead, to narrow the list.
3. Select the name, or press Enter or Tab for the one highlighted.

The mention shows as **@** and the name. It always shows the account's current name, so a renamed account reads its new one. Once someone no longer reads the discussion, their mention shows as plain text.

Fathom refuses a message, keeping your words, and says why under the editor:

- "Mention someone who sees Offline Sync.": someone you mentioned doesn't read the discussion.
- "Submit Offline Sync before mentioning anyone.": you drafted the record and it isn't submitted yet, so only you read its discussion.
- "Use at most 20 mentions in a message.": the message mentions too many people.

You're done when the posted message shows the name after **@**.

## Naming a Record

To name a record in a message, type **#** and the start of its name or key, then choose it from the list. The posted message shows its key and name, linked to it. See [Keys and links](keys-and-links.md#name-a-record-in-a-note).
