import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isPublicPushAddress, validatePushEndpoint } from '../apps/api/src/push';

test('push accepts known provider HTTPS endpoints only', () => {
  for (const endpoint of [
    'https://fcm.googleapis.com/fcm/send/fixture-token',
    'https://updates.push.services.mozilla.com/wpush/v2/fixture-token',
    'https://web.push.apple.com/fixture-token',
    'https://wns2-am3p.notify.windows.com/w/?token=fixture-token',
  ]) assert.equal(validatePushEndpoint(endpoint), endpoint);

  for (const endpoint of [
    'http://fcm.googleapis.com/fcm/send/fixture-token',
    'https://fcm.googleapis.com.example.test/fcm/send/fixture-token',
    'https://fcm.googleapis.com:9443/fcm/send/fixture-token',
    'https://test@fcm.googleapis.com/fcm/send/fixture-token',
    'https://fcm.googleapis.com/other-path',
    'https://fcm.googleapis.com/fcm/send/fixture-token#fragment',
    'https://127.0.0.1/fcm/send/fixture-token',
  ]) assert.equal(validatePushEndpoint(endpoint), null);
});

test('push DNS lookup permits only public unicast results', () => {
  for (const address of ['8.8.8.8', '2606:4700:4700::1111']) assert.equal(isPublicPushAddress(address), true);
  for (const address of ['127.0.0.1', '10.0.0.1', '169.254.0.1', '100.64.0.1', '::1', '::ffff:127.0.0.1', 'fc00::1', 'fe80::1', '2001:db8::1']) {
    assert.equal(isPublicPushAddress(address), false);
  }
});
