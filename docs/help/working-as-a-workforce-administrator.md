# Working as a Workforce Administrator

As a Workforce Administrator, you keep Fathom's records: its people and planned hires, reporting lines, feature teams, lists, working time and schedules. You also choose who sees personal and confidential data. If Fathom is brand new, start with [Setting Up Fathom](setting-up-fathom.md).

## What to Know First

- **Drafts:** most of your changes are drafts. Nobody else sees them until you submit them from **Private** in the top bar. They go live once someone whose role approves that kind of change approves them, such as a Project Manager or the Engineering Director.
- **Planned hires:** a planned hire is a job you plan to fill. Its **State** says where the hire stands, such as **Request to hire** or **Approved to hire**.
- **Feature teams:** a feature team is a group that works on features together, whoever its members report to.
- **Lists:** a list holds the choices a column offers, such as each site's name, so everyone's values are spelled the same way.

## Update People

### Add a New Starter

1. On **People**, select **New person**.
1. In **State**, choose **Hired**.
1. Fill in the rest of the details, and select **Add**.
1. Select **Private** in the top bar.
1. Tick the box in the table's heading, to tick all your changes.
1. Select **Submit** at the right of the page's heading.

To add several at once, paste them in from a spreadsheet. See [People](people.md#add-a-person-or-a-planned-hire).

### Record a Departure

1. On **People**, type the day they leave in the person's **End** cell. Don't remove them, so their row stays.
1. Select **Private** in the top bar.
1. Tick the box in the table's heading, to tick all your changes.
1. Select **Submit** at the right of the page's heading.

Once that day has passed, they show as having left. See [People](people.md#remove-a-person-or-planned-hire).

### Change Someone's Manager

1. If the new manager hasn't managed before, tick their **Has reports** on **People**.
1. Select **Private** in the top bar.
1. Tick the box in the table's heading, to tick all your changes.
1. Select **Submit** at the right of the page's heading, and wait for it to be approved.
1. On the person's row, choose their new manager in **Reports to**.
1. If the change took effect before today, type that day in **Reporting since**.
1. Select **Private** in the top bar.
1. Tick the box in the table's heading, to tick all your changes.
1. Select **Submit** at the right of the page's heading.

See [People](people.md#give-someone-a-new-manager).

## Plan Hiring

A planned hire goes through three rounds, each submitted and approved before the next.

### Request a Hire

1. On **People**, select **New person**.
1. In **State**, choose **Request to hire**.
1. Fill in the rest of the details, and select **Add**.
1. Select **Private** in the top bar.
1. Tick the box in the table's heading, to tick all your changes.
1. Select **Submit** at the right of the page's heading, and wait for the draft to be approved.

See [People](people.md#add-a-person-or-a-planned-hire).

### Mark a Hire Approved

1. Once the hire is agreed, change its **State** on **People** to **Approved to hire**.
1. Select **Private** in the top bar.
1. Tick the box in the table's heading, to tick all your changes.
1. Select **Submit** at the right of the page's heading, and wait for the draft to be approved.

See [People](people.md#change-a-person).

### Fill a Hire

1. Once someone is hired, select **Fill** in the planned hire's **Name** cell.
1. Choose **New person**, or **Existing person** for someone already here.
1. Fill in the form, and select **Fill** under it.
1. Select **Private** in the top bar.
1. Tick the box in the table's heading, to tick all your changes.
1. Select **Submit** at the right of the page's heading.

Once the fill is approved, the hire's allocations move to the person, and with them its feature teams. The teams it leads move too: the form lists them under **Leads**. See [People](people.md#fill-a-planned-hire).

## Staff Feature Teams

### Check a Team's Members

Someone is on a team in each month they're allocated to one of its features or activities, so an Engineering Manager or the Engineering Director moves them by changing their allocations. To check the move:

1. On **Capacity**, select **Features**.
1. Select **Group by**, and choose **Feature team**.
1. Find a feature or activity of the new team, and scroll to the month they move.

You're done when the work's cell names the person. See [Capacity](capacity.md#put-someone-on-a-feature-team).

### Change a Team's Lead

1. On the **Org chart**, choose **Feature teams** in the switch.
1. Select the **Feature teams** button, and choose the team. Its panel opens beside the chart.
1. Point at **Feature lead**, and select the pencil at its right.
1. Choose the new lead.
1. Submit your change from **Private** in the top bar.

**Members** has no pencil: its people are those allocated to the team's work. See [Org chart](org-chart.md#change-a-feature-team).

### Add, Rename or Remove a Team

On the **Org chart**, choose **Feature teams** in the switch beside the heading. Then:

- **To add a team:** open the **Feature teams** button's menu, and select **New feature team**. Type its **Name**, choose its **Feature lead**, and select **Add**.
- **To rename or remove a team:** select the **Feature teams** button, and choose the team. In its panel, change its **Name**, or select **Remove feature team** at its foot.

Then submit your changes from **Private** in the top bar.

See [Org chart](org-chart.md#change-a-feature-team).

## Set Up Lists

Every change to a list is a draft, which goes live once someone whose role approves configuration approves it. A new list made with **New list** in a column's dialog on any table but **People**, and any change to it before it's approved, is approved by whoever approves that column instead.

### Add Choices

1. On **Lists**, point at the list's row, and select the details button: the small box at the right of its **Name** cell. Its choices open beside the table.
1. In the empty row at the end, type the choice's **Name**, and press Enter.
1. Select **Private** in the top bar.
1. Tick the box in the table's heading, to tick all your changes.
1. Select **Submit** at the right of the page's heading.

To add many at once, paste one choice per line. See [Lists](lists.md#add-choices).

### Rename Statuses

**Statuses**, **Proposal statuses** and **Hiring states** are built-in lists. You can rename their choices to the words your organization uses. In **Statuses** and **Hiring states**, each choice also has a meaning Fathom acts on, which stays the same when you rename it.

1. On **Lists**, open the list, such as **Hiring states**.
1. Select a choice, such as **Request to hire**.
1. Type its new name, and press Enter.
1. Select **Private** in the top bar.
1. Tick the box in the table's heading, to tick all your changes.
1. Select **Submit** at the right of the page's heading.

See [Lists](lists.md#change-a-choice).

### Retire a Choice

1. In the list's panel, open the choice's **⋯** menu.
1. Select **Retire**.
1. Select **Private** in the top bar.
1. Tick the box in the table's heading, to tick all your changes.
1. Select **Submit** at the right of the page's heading.

The choice stays on the records that hold it, but columns no longer offer it. See [Lists](lists.md#retire-or-remove-a-choice).

### Make a List

1. On **Lists**, select **New list**.
1. Type the list's **Name**.
1. Choose its **Class**: **Personal** or **Confidential** if its values are private, or **General**.
1. Select **Create list**.
1. Add its choices.
1. Select **Private** in the top bar.
1. Tick the box in the table's heading, to tick all your changes.
1. Select **Submit** at the right of the page's heading.

To use it on **People**, add a column that picks from it. See [Lists](lists.md#make-a-list).

## Set Working Time and Cycles

### Set Hours and Working Days

1. Open **Planning settings**, under **Administration**.
1. Select the value of **Hours a day** or **Working days a month**.
1. Type the new value, and press Enter.
1. Select **Private** in the top bar.
1. Tick the box in the table's heading, to tick all your changes.
1. Select **Submit** at the right of the page's heading.

Once it's approved, estimates on **Features** read differently in person-days, weeks and months. To choose which days are working days, select the value of **Working days**, and tick them. See [Planning settings](planning-settings.md#change-a-setting).

### Add a Schedule

A schedule is a repeating set of cycles, such as one product line's quarters.

1. On **Releases**, select **Schedules**.
1. Select **New schedule**.
1. Type its **Name**, and select **Add schedule**.
1. In its panel, select the pencil beside **Name pattern**.
1. Type when the **First cycle starts**.
1. Type how long **Each cycle lasts**.
1. Select **Set up cycles**.
1. Select **Private** in the top bar.
1. Tick the box in the table's heading, to tick all your changes.
1. Select **Submit** at the right of the page's heading.

See [Releases](releases.md#add-a-schedule).

## Set Data Classes

A change of class takes effect straight away, with no draft and no **Undo**. It's recorded in the access history.

### See Data Classes

1. Select the **Data classes** page, under **Administration**.
1. Read each row's class, and its **About**, which says where the data shows.

See [Data classes](data-classes.md#see-what-each-class-holds).

### Change a Class

1. On **Data classes**, select **Change class…** in the row's ⋯ menu.
1. Choose the class.
1. Select **Change**.

To go back, change the class again. See [Data classes](data-classes.md#change-a-class).

You're done when **People** shows everyone with their right manager and team, and nothing of yours is waiting for approval.
