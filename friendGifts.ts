export const FRIEND_GIFT_MESSAGES = [
  {
    id: 'thinking_of_you',
    label: 'Thinking of you',
    image: require('./assets_new/social/cards/card_thinking_of_you.png'),
  },
  {
    id: 'happy_holidays',
    label: 'Happy holidays',
    image: require('./assets_new/social/cards/card_happy_holidays.png'),
  },
  {
    id: 'merry_christmas',
    label: 'Merry Christmas',
    image: require('./assets_new/social/cards/card_merry_christmas.png'),
  },
  {
    id: 'happy_new_year',
    label: 'Happy New Year',
    image: require('./assets_new/social/cards/card_happy_new_year.png'),
  },
] as const;

export type FriendGiftMessageId = (typeof FRIEND_GIFT_MESSAGES)[number]['id'];

export const getFriendGiftMessage = (messageId: string) =>
  FRIEND_GIFT_MESSAGES.find((message) => message.id === messageId);

export const describeFriendGiftError = (error: unknown) => {
  const message = error instanceof Error ? error.message : 'The gift request failed. Please try again.';
  if (
    message.includes('schema cache') ||
    message.includes('function public.list_my_friend_gifts') ||
    message.includes('function public.send_friend_gift') ||
    message.includes('function public.claim_friend_gift') ||
    message.includes('function public.acknowledge_friend_gift')
  ) {
    return 'Gift mail is not enabled on the server yet. Apply migration 202612240006_friend_gifts.sql, then refresh.';
  }
  return message;
};
