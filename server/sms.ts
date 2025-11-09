import twilio from 'twilio';

const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
const twilioPhoneNumber = process.env.TWILIO_PHONE_NUMBER;

let client: ReturnType<typeof twilio> | null = null;

function getTwilioClient() {
  if (!accountSid || !authToken || !twilioPhoneNumber) {
    console.warn('⚠️ Twilio credentials not configured. SMS notifications will not be sent.');
    return null;
  }

  if (!client) {
    client = twilio(accountSid, authToken);
  }

  return client;
}

function isValidE164PhoneNumber(phoneNumber: string | null | undefined): boolean {
  if (!phoneNumber) return false;
  const e164Regex = /^\+[1-9]\d{1,14}$/;
  return e164Regex.test(phoneNumber);
}

export async function sendGoalMentionSMS(
  recipientPhone: string,
  recipientName: string,
  commenterName: string,
  goalTitle: string,
  goalId: string
): Promise<boolean> {
  const twilioClient = getTwilioClient();
  if (!twilioClient || !isValidE164PhoneNumber(recipientPhone)) {
    console.log(`📱 Skipping SMS to ${recipientName}: ${!twilioClient ? 'Twilio not configured' : 'Invalid phone number'}`);
    return false;
  }

  try {
    const message = await twilioClient.messages.create({
      body: `${commenterName} mentioned you in a comment on goal "${goalTitle}". Check your team dashboard for details.`,
      to: recipientPhone,
      from: twilioPhoneNumber
    });

    console.log(`📱 Goal mention SMS sent to ${recipientName}: ${message.sid}`);
    return true;
  } catch (error) {
    console.error(`❌ Failed to send goal mention SMS to ${recipientName}:`, error);
    return false;
  }
}

export async function sendIssueMentionSMS(
  recipientPhone: string,
  recipientName: string,
  commenterName: string,
  issueTitle: string,
  issueId: string
): Promise<boolean> {
  const twilioClient = getTwilioClient();
  if (!twilioClient || !isValidE164PhoneNumber(recipientPhone)) {
    console.log(`📱 Skipping SMS to ${recipientName}: ${!twilioClient ? 'Twilio not configured' : 'Invalid phone number'}`);
    return false;
  }

  try {
    const message = await twilioClient.messages.create({
      body: `${commenterName} mentioned you in a comment on issue "${issueTitle}". Check your team dashboard for details.`,
      to: recipientPhone,
      from: twilioPhoneNumber
    });

    console.log(`📱 Issue mention SMS sent to ${recipientName}: ${message.sid}`);
    return true;
  } catch (error) {
    console.error(`❌ Failed to send issue mention SMS to ${recipientName}:`, error);
    return false;
  }
}

export async function sendTodoMentionSMS(
  recipientPhone: string,
  recipientName: string,
  commenterName: string,
  todoTitle: string,
  todoId: string
): Promise<boolean> {
  const twilioClient = getTwilioClient();
  if (!twilioClient || !isValidE164PhoneNumber(recipientPhone)) {
    console.log(`📱 Skipping SMS to ${recipientName}: ${!twilioClient ? 'Twilio not configured' : 'Invalid phone number'}`);
    return false;
  }

  try {
    const message = await twilioClient.messages.create({
      body: `${commenterName} mentioned you in a comment on todo "${todoTitle}". Check your tasks for details.`,
      to: recipientPhone,
      from: twilioPhoneNumber
    });

    console.log(`📱 Todo mention SMS sent to ${recipientName}: ${message.sid}`);
    return true;
  } catch (error) {
    console.error(`❌ Failed to send todo mention SMS to ${recipientName}:`, error);
    return false;
  }
}

export async function sendTodoAssignmentSMS(
  recipientPhone: string,
  recipientName: string,
  assignerName: string,
  todoTitle: string,
  todoId: string,
  dueDate?: string,
  isReassignment: boolean = false
): Promise<boolean> {
  const twilioClient = getTwilioClient();
  if (!twilioClient || !isValidE164PhoneNumber(recipientPhone)) {
    console.log(`📱 Skipping SMS to ${recipientName}: ${!twilioClient ? 'Twilio not configured' : 'Invalid phone number'}`);
    return false;
  }

  try {
    const action = isReassignment ? 'reassigned' : 'assigned';
    let messageBody = `${assignerName} ${action} a todo to you: "${todoTitle}"`;
    
    if (dueDate) {
      const formattedDate = new Date(dueDate).toLocaleDateString('en-US', { 
        month: 'short', 
        day: 'numeric', 
        year: 'numeric' 
      });
      messageBody += ` (Due: ${formattedDate})`;
    }

    messageBody += '. Check your tasks for details.';

    const message = await twilioClient.messages.create({
      body: messageBody,
      to: recipientPhone,
      from: twilioPhoneNumber
    });

    console.log(`📱 Todo assignment SMS sent to ${recipientName}: ${message.sid}`);
    return true;
  } catch (error) {
    console.error(`❌ Failed to send todo assignment SMS to ${recipientName}:`, error);
    return false;
  }
}
