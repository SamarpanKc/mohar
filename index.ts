// App entry. Besides the router, registers the task Android runs when a bank SMS
// arrives (plugins/sms/MoharSmsTaskService.kt), which also works with the app closed.
import 'expo-router/entry';
import { AppRegistry } from 'react-native';

import { NEW_SMS_TASK, onNewSms } from './src/features/capture/live';

AppRegistry.registerHeadlessTask(NEW_SMS_TASK, () => onNewSms);
