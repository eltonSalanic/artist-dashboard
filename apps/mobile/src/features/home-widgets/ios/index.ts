/**
 * Every iOS widget, imported so `createWidget` registers its layout with the
 * extension at app start. Add a widget here and in home-widgets.config.js.
 */
import Activity from './activity';
import BandFocus from './band-focus';
import BandGlance from './band-glance';
import Goals from './goals';
import Inbox from './inbox';
import Mascot from './mascot';
import Money from './money';
import MyTodos from './my-todos';
import NextRehearsal from './next-rehearsal';
import NextShow from './next-show';
import Notes from './notes';
import Reminders from './reminders';
import UpNext from './up-next';

export const IOS_WIDGETS = [
  NextShow, UpNext, MyTodos, Reminders, BandFocus, Goals,
  Money, Activity, Inbox, Notes, BandGlance, NextRehearsal, Mascot,
];
