// "About app": who made the app (Xeon Net), version, support, privacy policy and account deletion request.
import React from 'react';
import { View, Image, Linking, Alert } from 'react-native';
import Constants from 'expo-constants';
import { Btn, Card, T, Row, Icon, DEV_LOGO_FULL } from './ui';
import { APP_NAME, DEVELOPER, DEVELOPER_SITE, SUPPORT_WHATSAPP, SUPPORT_EMAIL, PRIVACY_URL } from './config';
import { whatsApp } from './share';

const open = u => Linking.openURL(u).catch(() => Alert.alert('Could not open', u));
export const VERSION = ((Constants.expoConfig && Constants.expoConfig.version) || '1.0.0') + (Constants.nativeBuildVersion ? ' (' + Constants.nativeBuildVersion + ')' : '');

export default function About({ account }) {
  const site = DEVELOPER_SITE.replace(/^https?:\/\//, '');
  const who = account ? [account.name, account.email, account.company && account.company.name].filter(Boolean).join(', ') : '';
  const contact = text => SUPPORT_WHATSAPP ? whatsApp(SUPPORT_WHATSAPP, text) : SUPPORT_EMAIL ? open('mailto:' + SUPPORT_EMAIL + '?subject=' + encodeURIComponent(APP_NAME) + '&body=' + encodeURIComponent(text)) : open(DEVELOPER_SITE);
  return (<>
    <Card style={{ alignItems: 'center' }}>
      <T m>Designed and developed by</T>
      <Image source={DEV_LOGO_FULL} style={{ width: 230, height: 165, marginTop: 6 }} resizeMode="contain" />
      <T b style={{ fontSize: 18, marginTop: 8 }}>{APP_NAME}</T><T m>Version {VERSION}</T>
      <T style={{ textAlign: 'center', marginTop: 8 }}>{DEVELOPER} makes this app for rent-a-car businesses: bookings, customers, cars, payments, invoices and reports, working even without internet.</T>
      <Btn icon="web" t={site} style={{ marginTop: 12, alignSelf: 'stretch' }} onPress={() => open(DEVELOPER_SITE)} />
      {SUPPORT_WHATSAPP || SUPPORT_EMAIL ? <Btn o icon={SUPPORT_WHATSAPP ? 'whatsapp' : 'email'} t={'Contact ' + DEVELOPER + ' support'} style={{ marginTop: 8, alignSelf: 'stretch' }} onPress={() => contact('Hello ' + DEVELOPER + ', I need help with ' + APP_NAME + '. ' + who)} /> : null}
    </Card>
    <Card><Row><Icon n="shield-check" /><T b style={{ fontSize: 16 }}>Your data</T></Row>
      <T m style={{ marginTop: 6 }}>Bookings, payments, cars and customer details (name, CNIC number, mobile) are saved on this phone and backed up online for your company only. Customer photos, CNIC and licence pictures, car photos and videos stay only on this phone and are never uploaded.</T>
      {PRIVACY_URL ? <Btn o icon="file-document-outline" t="Privacy policy" style={{ marginTop: 10 }} onPress={() => open(PRIVACY_URL)} /> : null}
      <Btn o danger icon="account-remove" t="Request account deletion" style={{ marginTop: 8 }} onPress={() => Alert.alert('Delete your account?', DEVELOPER + ' will delete your login and your online data after checking the request. Company owners can also ask their staff logins to be removed.',
        [{ text: 'Cancel', style: 'cancel' }, { text: 'Send request', onPress: () => contact('Please delete my ' + APP_NAME + ' account: ' + who) }])} />
    </Card></>);
}
