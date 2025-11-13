interface GoogleChatCard {
  cardsV2: Array<{
    card: {
      header?: {
        title: string;
        subtitle?: string;
      };
      sections: Array<{
        widgets: Array<any>;
      }>;
    };
  }>;
}

async function sendGoogleChatMessage(
  webhookUrl: string,
  message: string | GoogleChatCard
): Promise<boolean> {
  if (!webhookUrl || webhookUrl.trim() === '') {
    console.log('💬 Skipping Google Chat: No webhook URL configured');
    return false;
  }

  try {
    const payload = typeof message === 'string' ? { text: message } : message;
    
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`❌ Google Chat webhook error (${response.status}):`, errorText);
      return false;
    }

    console.log('✅ Google Chat message sent successfully');
    return true;
  } catch (error) {
    console.error('❌ Failed to send Google Chat message:', error);
    return false;
  }
}

function createCard(
  title: string,
  subtitle: string | undefined,
  textContent: string,
  buttonText?: string,
  buttonUrl?: string
): GoogleChatCard {
  const widgets: Array<any> = [
    {
      textParagraph: {
        text: textContent,
      },
    },
  ];

  if (buttonText && buttonUrl) {
    widgets.push({
      buttonList: {
        buttons: [
          {
            text: buttonText,
            onClick: {
              openLink: {
                url: buttonUrl,
              },
            },
          },
        ],
      },
    });
  }

  return {
    cardsV2: [
      {
        card: {
          header: {
            title,
            subtitle,
          },
          sections: [
            {
              widgets,
            },
          ],
        },
      },
    ],
  };
}

export async function sendTodoAssignmentGoogleChat(
  webhookUrl: string,
  recipientName: string,
  assignerName: string,
  todoTitle: string,
  todoId: string,
  dueDate?: string,
  isReassignment: boolean = false
): Promise<boolean> {
  if (!webhookUrl) {
    console.log('💬 Skipping Google Chat: No webhook URL configured');
    return false;
  }

  const action = isReassignment ? 'reassigned' : 'assigned';
  let textContent = `${assignerName} ${action} a todo to ${recipientName}: "${todoTitle}"`;
  
  if (dueDate) {
    const formattedDate = new Date(dueDate).toLocaleDateString('en-US', { 
      month: 'short', 
      day: 'numeric', 
      year: 'numeric' 
    });
    textContent += `\n\n📅 Due: ${formattedDate}`;
  }

  const appUrl = process.env.REPL_SLUG 
    ? `https://${process.env.REPL_SLUG}.${process.env.REPLIT_DEV_DOMAIN}`
    : 'http://localhost:5000';
  const todoUrl = `${appUrl}/todos/${todoId}`;

  const card = createCard(
    '📋 Todo Assignment',
    undefined,
    textContent,
    'View Todo',
    todoUrl
  );

  return sendGoogleChatMessage(webhookUrl, card);
}

export async function sendGoalMentionGoogleChat(
  webhookUrl: string,
  recipientName: string,
  commenterName: string,
  goalTitle: string,
  goalId: string
): Promise<boolean> {
  if (!webhookUrl) {
    console.log('💬 Skipping Google Chat: No webhook URL configured');
    return false;
  }

  const textContent = `${commenterName} mentioned ${recipientName} in a comment on goal "${goalTitle}"`;

  const appUrl = process.env.REPL_SLUG 
    ? `https://${process.env.REPL_SLUG}.${process.env.REPLIT_DEV_DOMAIN}`
    : 'http://localhost:5000';
  const goalUrl = `${appUrl}/goals/${goalId}`;

  const card = createCard(
    '🎯 Goal Mention',
    undefined,
    textContent,
    'View Goal',
    goalUrl
  );

  return sendGoogleChatMessage(webhookUrl, card);
}

export async function sendIssueMentionGoogleChat(
  webhookUrl: string,
  recipientName: string,
  commenterName: string,
  issueTitle: string,
  issueId: string
): Promise<boolean> {
  if (!webhookUrl) {
    console.log('💬 Skipping Google Chat: No webhook URL configured');
    return false;
  }

  const textContent = `${commenterName} mentioned ${recipientName} in a comment on issue "${issueTitle}"`;

  const appUrl = process.env.REPL_SLUG 
    ? `https://${process.env.REPL_SLUG}.${process.env.REPLIT_DEV_DOMAIN}`
    : 'http://localhost:5000';
  const issueUrl = `${appUrl}/issues/${issueId}`;

  const card = createCard(
    '⚠️ Issue Mention',
    undefined,
    textContent,
    'View Issue',
    issueUrl
  );

  return sendGoogleChatMessage(webhookUrl, card);
}

export async function sendTodoMentionGoogleChat(
  webhookUrl: string,
  recipientName: string,
  commenterName: string,
  todoTitle: string,
  todoId: string
): Promise<boolean> {
  if (!webhookUrl) {
    console.log('💬 Skipping Google Chat: No webhook URL configured');
    return false;
  }

  const textContent = `${commenterName} mentioned ${recipientName} in a comment on todo "${todoTitle}"`;

  const appUrl = process.env.REPL_SLUG 
    ? `https://${process.env.REPL_SLUG}.${process.env.REPLIT_DEV_DOMAIN}`
    : 'http://localhost:5000';
  const todoUrl = `${appUrl}/todos/${todoId}`;

  const card = createCard(
    '📝 Todo Mention',
    undefined,
    textContent,
    'View Todo',
    todoUrl
  );

  return sendGoogleChatMessage(webhookUrl, card);
}

export async function sendMeetingReminderGoogleChat(
  webhookUrl: string,
  meetingTitle: string,
  meetingId: string,
  startTime: string,
  minutesUntilStart: number
): Promise<boolean> {
  if (!webhookUrl) {
    console.log('💬 Skipping Google Chat: No webhook URL configured');
    return false;
  }

  const formattedTime = new Date(startTime).toLocaleString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

  const textContent = `Meeting "${meetingTitle}" starts in ${minutesUntilStart} minutes\n\n🕐 ${formattedTime}`;

  const appUrl = process.env.REPL_SLUG 
    ? `https://${process.env.REPL_SLUG}.${process.env.REPLIT_DEV_DOMAIN}`
    : 'http://localhost:5000';
  const meetingUrl = `${appUrl}/meetings/${meetingId}`;

  const card = createCard(
    '📅 Meeting Reminder',
    undefined,
    textContent,
    'Join Meeting',
    meetingUrl
  );

  return sendGoogleChatMessage(webhookUrl, card);
}

export async function testGoogleChatWebhook(webhookUrl: string): Promise<boolean> {
  if (!webhookUrl) {
    console.log('💬 Cannot test: No webhook URL provided');
    return false;
  }

  const card = createCard(
    '✅ Test Successful',
    'Google Chat Integration',
    'Your Google Chat webhook is configured correctly! Team notifications will now appear in this space.',
    undefined,
    undefined
  );

  return sendGoogleChatMessage(webhookUrl, card);
}
