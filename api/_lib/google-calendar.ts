/**
 * Calendar link generator for attendee confirmation emails.
 * Formats a template link that attendees can click to add the event to their own calendar.
 */

export function generateAddToCalendarLink(data: {
  title: string;
  description: string;
  startTime: string; // ISO 8601
  endTime: string; // ISO 8601
  meetingLink?: string | null;
  location?: string | null;
}): string {
  // Format dates for Google Calendar URL (YYYYMMDDTHHmmssZ)
  const formatDate = (isoString: string) => {
    return isoString.replace(/[-:]/g, '').split('.')[0] + 'Z';
  };

  const startDate = formatDate(data.startTime);
  const endDate = formatDate(data.endTime);

  // Build description
  let description = data.description;
  if (data.meetingLink) {
    description += `\n\nJoin the meeting: ${data.meetingLink}`;
  }

  // Build the URL
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: data.title,
    dates: `${startDate}/${endDate}`,
    details: description,
    location: data.meetingLink || data.location || 'Online',
    ctz: 'Africa/Lagos',
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
