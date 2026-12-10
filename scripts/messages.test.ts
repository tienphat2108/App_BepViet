import assert from 'node:assert/strict';
import test from 'node:test';
import { FriendState } from '../src/types';
import {
  addMembersToChatGroup,
  canMessageFriend,
  countTotalUnreadMessages,
  createChatGroup,
  deleteChatGroup,
  markConversationRead,
  sendDirectMessage,
  sendGroupMessage,
} from '../src/services/messages';

const selfKey = 'email:me@example.com';
const friendKey = 'name:cô ba sài gòn';
const strangerKey = 'name:người lạ';

const friendState: FriendState = {
  friends: [{ key: friendKey, name: 'Cô Ba Sài Gòn', avatar: '', since: '2026-11-30T10:00:00.000Z' }],
  incoming: [],
  outgoing: [],
};

test('allows sending a direct message only to confirmed friends', () => {
  assert.equal(canMessageFriend(friendState, friendKey), true);
  assert.equal(canMessageFriend(friendState, strangerKey), false);

  const ok = sendDirectMessage({}, friendState, selfKey, friendKey, '  Chào Cô Ba!  ');
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.message.text, 'Chào Cô Ba!');
    assert.equal(ok.conversations[friendKey].length, 1);
  }
});

test('blocks sending messages to non-friends and after unfriending', () => {
  const blocked = sendDirectMessage({}, friendState, selfKey, strangerKey, 'Xin chào');
  assert.deepEqual(blocked, { ok: false, reason: 'not_friends' });

  const afterUnfriend: FriendState = { friends: [], incoming: [], outgoing: [] };
  const blockedAfter = sendDirectMessage({}, afterUnfriend, selfKey, friendKey, 'Còn đó không?');
  assert.deepEqual(blockedAfter, { ok: false, reason: 'not_friends' });
});

test('rejects blank messages and tracks unread counts only for active friends', () => {
  const blank = sendDirectMessage({}, friendState, selfKey, friendKey, '    ');
  assert.deepEqual(blank, { ok: false, reason: 'empty' });

  const conversations = {
    [friendKey]: [
      {
        id: 'm1',
        senderKey: friendKey,
        receiverKey: selfKey,
        text: 'Hôm nay nấu món gì?',
        createdAt: '2026-11-30T11:00:00.000Z',
        read: false,
      },
    ],
    [strangerKey]: [
      {
        id: 'm2',
        senderKey: strangerKey,
        receiverKey: selfKey,
        text: 'Tin từ người đã hủy kết bạn',
        createdAt: '2026-11-30T11:05:00.000Z',
        read: false,
      },
    ],
  };

  assert.equal(countTotalUnreadMessages(conversations, friendState, selfKey), 1);
  const read = markConversationRead(conversations, friendKey, selfKey);
  assert.equal(countTotalUnreadMessages(read, friendState, selfKey), 0);
});

test('supports creating chat groups, adding members, sending shared dish cards, and deleting groups', () => {
  const created = createChatGroup(
    [],
    'Bếp nhà mình',
    { key: selfKey, name: 'Minh' },
    [{ key: friendKey, name: 'Cô Ba Sài Gòn' }]
  );
  assert.equal(created.ok, true);
  assert.ok(created.group);
  assert.equal(created.group.members.length, 2);

  const expanded = addMembersToChatGroup(created.groups, created.group.id, [
    { key: 'member-bo', name: 'Bố' },
    { key: friendKey, name: 'Cô Ba Sài Gòn' }, // duplicate ignored
  ]);
  assert.equal(expanded[0].members.length, 3);

  const sent = sendGroupMessage(
    expanded,
    created.group.id,
    { key: selfKey, name: 'Minh' },
    'Tối nay ăn món này nhé!',
    {
      recipeId: 'pho-bo-ha-noi',
      title: 'Phở Bò Hà Nội',
      titleEn: 'Hanoi Beef Pho',
      calories: 480,
      cookTimeMinutes: 45,
    }
  );
  assert.equal(sent.ok, true);
  assert.equal(sent.groups[0].messages.length, 1);
  assert.equal(sent.groups[0].messages[0].sharedRecipe?.recipeId, 'pho-bo-ha-noi');

  const afterDelete = deleteChatGroup(sent.groups, created.group.id);
  assert.equal(afterDelete.length, 0);
});
