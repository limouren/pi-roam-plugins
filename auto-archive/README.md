# Auto-archive sessions

In **Global settings → This Pi → Auto-archive sessions**, enter the number of days (1–365) and select **Save**. To turn off auto-archiving, enter **0** and select **Save**. The default is **3 days**. Only owners can change this setting.

To run a check immediately, select **Clean up now** below the interval. The button uses the saved interval and shows how many sessions it archived. It does not change the hourly schedule.

The server checks five minutes after start or plugin reload, then hourly. It counts from the last input or final answer, or from creation for an empty session. Opening a session does not reset the timer. Pin a session to keep it in the sidebar. Sessions with running agents or other people or groups with access are skipped.

To bring a session back, open **Archive** in the sidebar and select **Restore**. A session archived by this plugin gets a new inactivity period when the next check sees it again. The plugin never deletes sessions or files.
