# Accounts

The **Accounts** page lists everyone who can sign in to Fathom. You find it under **Administration** in the left-hand menu, if your role sees administration. If your role also manages accounts, as the Administrator does, you can make and change accounts there.

## What to Know First

- **Accounts and roles:** each account holds one or more roles. A role decides what its holder sees and does. You make and change roles on the [Roles](roles.md) page.
- **Default role:** an account with several roles acts as one at a time. Its holder chooses which from their account menu. A new sign-in starts as the role last chosen in that browser, or else as the account's default role.
- **Generated passwords:** you never choose a password for someone. Fathom makes one, shows it to you once, and asks its holder to change it at their first sign-in.
- **No drafts:** changes to accounts take effect straight away. Nobody approves them. Each one is recorded in the access history.

See [Access history](access-history.md) for more.

The table shows each account's **Name**, **Email address**, **Roles**, **Status** and the day it was **Created**. It's read only.

To see an account's details, select its name. They open in a panel beside the table, with the buttons for changing the account under them. The same actions are in the account's **⋯** menu, at the end of its row, and in the **⋯** at the top of its details.

## Make an Account

1. Select **New account**.
1. Type the person's **Name**. No other account can have the same one, even a deactivated one.
1. Type their **Email address**. No other account can have the same one.
1. Tick each role the account holds. **Team Member** starts ticked: untick it if the account doesn't need it.
1. If more than one is ticked, choose the **Default role**.
1. Select **Create account**. Fathom shows the account's new password.
1. Select **Copy**, and give the password to its holder.
1. Select **Done**.

The password isn't shown again. If it's lost, reset it. How long it is, and what it's made of, follow the rules for generated passwords on the **Application settings** page.

You're done when the new account's row shows its name, roles and **Active**.

See [Application settings](settings.md) for more.

## Change an Account

1. Open the account's details.
1. Select **Edit…**.
1. Change the **Name**, the **Email address**, the roles or the **Default role**.
1. Select **Save**.

You're done when the account's details show your change.

## Reset a Password

1. Open the account's details.
1. Select **Reset password…**.
1. Select **Reset password** in the dialog. Fathom shows a new password.
1. Select **Copy**, and give the password to its holder.
1. Select **Done**.

The holder is signed out everywhere, and changes the password at their next sign-in.

You can't reset your own password here. You change it from your account menu instead.

You're done when you've given the new password to its holder.

## Deactivate an Account

Deactivating an account stops it signing in. Fathom never deletes accounts, since the change history and the access history name them.

1. Open the account's details.
1. Select **Deactivate…**.
1. Select **Deactivate** in the dialog.

You're done when its **Status** says **Deactivated**. The account is signed out everywhere.

## Reactivate an Account

1. Open the account's details.
1. Select **Reactivate…**.
1. Select **Reactivate** in the dialog.

If you deactivate your own account, someone else who manages accounts has to reactivate it.

You're done when its **Status** says **Active**.

## Find an Account

- Type part of a name or an email address in the search box.
- To show only active or deactivated accounts, filter the **Status** column. Open its menu, and select **Filter…**. Then tick **Active** or **Deactivated**.
- To show only the accounts that hold a role, filter the **Roles** column the same way, and tick the role.
- To keep a search, filter or sort and come back to it, save it as a view. See [Saved views](saved-views.md).

## See Accounts on a Timeline

Select **Timeline** beside the **Accounts** heading to see the accounts you choose, each on the day it was created. See [A table's timeline](timelines.md).

You're done when each account you added shows on the day it was created.

## Export the Accounts

Exporting saves the table of accounts as a file you can open in a spreadsheet.

1. Select the **Export** button at the right of the page's heading. Its icon is an arrow pointing down to a line.
1. Choose **CSV file** or **TSV file**.
1. Fathom asks first, since accounts' names and email addresses are Personal data. Select **Export** to go ahead.
1. Choose where to save it, if your browser asks.

The file holds the columns the table shows, in their order, and the rows the search and filters leave. The export is recorded in the access history.

You're done when the file is saved.

## Marks on the Page

- **This account** marks your own row.
- **(default)** after a role, in **Roles**, marks the default role of an account that holds several.
- **Active** or **Deactivated**, in **Status**, says whether the account can sign in.
- **A greyed-out role, or a greyed-out Deactivate…**, says why: "No other account can manage accounts." Fathom always keeps one account able to manage accounts, so nobody is locked out. To free it, give another account a role with **Edit Administration** first.
