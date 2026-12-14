// App entry. Besides the router, registers the tasks Android runs when a bank SMS
// arrives (plugins/sms/MoharSmsTaskService.kt) or a payment alert is posted
// (plugins/sms/MoharAlerts.kt); both also work with the app closed.
import 'expo-router/entry';
import { AppRegistry } from 'react-native';

import { NEW_ALERT_TASK, NEW_SMS_TASK, onNewAlert, onNewSms } from './src/features/capture/live';

AppRegistry.registerHeadlessTask(NEW_SMS_TASK, () => onNewSms);
AppRegistry.registerHeadlessTask(NEW_ALERT_TASK, () => onNewAlert);
