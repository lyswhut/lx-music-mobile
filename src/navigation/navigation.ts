import { Platform } from 'react-native'
import { Navigation, OptionsModalPresentationStyle, OptionsModalTransitionStyle, type AnimationOptions } from 'react-native-navigation'
// import { InteractionManager } from 'react-native'

import {
  HOME_SCREEN,
  PLAY_DETAIL_SCREEN,
  SONGLIST_DETAIL_SCREEN,
  COMMENT_SCREEN,
  ARTIST_ALBUM_SCREEN,
  DRIVING_MODE_SCREEN,
  // SETTING_SCREEN,
} from './screenNames'
import { type ArtistAlbumRouteParams } from '@/screens/ArtistAlbum'

import themeState from '@/store/theme/state'
import { NAV_SHEAR_NATIVE_IDS } from '@/config/constant'
import { getNavigationBarOptions, getStatusBarStyle } from './utils'
import { windowSizeTools } from '@/utils/windowSizeTools'
import { type ListInfoItem } from '@/store/songlist/state'

const getPushOptions = (androidAnimations: () => AnimationOptions) =>
  Platform.OS == 'ios' ? { popGesture: true } : { animations: androidAnimations() }

// const store = getStore()
// const getTheme = () => getter('common', 'theme')(store.getState())

export async function pushHomeScreen() {
  /*
    Navigation.setDefaultOptions({
      topBar: {
        background: {
          color: '#039893',
        },
        title: {
          color: 'white',
        },
        backButton: {
          title: '', // Remove previous screen name from back button
          color: 'white',
        },
        buttonColor: 'white',
      },
      statusBar: {
        style: 'light',
      },
      layout: {
        orientation: ['portrait'],
      },
      bottomTabs: {
        titleDisplayMode: 'alwaysShow',
      },
      bottomTab: {
        textColor: 'gray',
        selectedTextColor: 'black',
        iconColor: 'gray',
        selectedIconColor: 'black',
      },
    })
  */

  const theme = themeState.theme
  return Navigation.setRoot({
    root: {
      stack: {
        children: [{
          component: {
            name: HOME_SCREEN,
            options: {
              topBar: {
                visible: false,
                height: 0,
                drawBehind: false,
              },
              statusBar: {
                drawBehind: true,
                visible: true,
                style: getStatusBarStyle(theme.isDark),
                backgroundColor: 'transparent',
              },
              ...getNavigationBarOptions(theme['c-content-background']),
              layout: {
                componentBackgroundColor: theme['c-content-background'],
              },
            },
          },
        }],
      },
    },
  })
}
export function showPlayDetailScreen(skipAnimation = false) {
  requestAnimationFrame(() => {
    const theme = themeState.theme
    // Keep the previous screen attached while the player follows the finger.
    void Navigation.showModal({
      stack: {
        children: [{
          component: {
            name: PLAY_DETAIL_SCREEN,
            options: {
              ...(Platform.OS == 'ios' ? {
                modalPresentationStyle: OptionsModalPresentationStyle.overFullScreen,
                modalTransitionStyle: OptionsModalTransitionStyle.coverVertical,
              } : { modalPresentationStyle: OptionsModalPresentationStyle.overCurrentContext }),
              topBar: { visible: false, height: 0, drawBehind: false },
              statusBar: {
                drawBehind: true,
                visible: true,
                style: getStatusBarStyle(theme.isDark),
                backgroundColor: 'transparent',
              },
              ...getNavigationBarOptions(theme['c-content-background']),
              layout: { backgroundColor: 'transparent', componentBackgroundColor: 'transparent' },
              animations: Platform.OS == 'ios' ? {
                showModal: { enter: { enabled: !skipAnimation, waitForRender: true } },
                dismissModal: { exit: { enabled: true } },
              } : {
                showModal: skipAnimation ? { enter: { enabled: false, waitForRender: true } } : {
                  enter: { waitForRender: true },
                  sharedElementTransitions: [
                    {
                      fromId: NAV_SHEAR_NATIVE_IDS.playDetail_pic,
                      toId: NAV_SHEAR_NATIVE_IDS.playDetail_pic,
                      interpolation: { type: 'spring' },
                    },
                  ],
                  elementTransitions: [
                    {
                      id: NAV_SHEAR_NATIVE_IDS.playDetail_header,
                      alpha: {
                        from: 0,
                        duration: 280,
                        interpolation: { type: 'decelerate' },
                      },
                      translationY: {
                        from: -24,
                        duration: 280,
                        interpolation: { type: 'decelerate' },
                      },
                    },
                    {
                      id: NAV_SHEAR_NATIVE_IDS.playDetail_player,
                      alpha: {
                        from: 0,
                        duration: 300,
                        interpolation: { type: 'decelerate' },
                      },
                      translationY: {
                        from: 36,
                        duration: 300,
                        interpolation: { type: 'decelerate' },
                      },
                    },
                  ],
                },
                dismissModal: {
                  exit: {
                    translationY: {
                      from: 0,
                      to: windowSizeTools.getSize().height,
                      duration: 250,
                      interpolation: { type: 'fastOutSlowIn' },
                    },
                  },
                },
              },
            },
          },
        }],
      },
    })
  })
}

export function pushSonglistDetailScreen(componentId: string, info: ListInfoItem) {
  const theme = themeState.theme

  requestAnimationFrame(() => {
    void Navigation.push(componentId, {
      component: {
        name: SONGLIST_DETAIL_SCREEN,
        passProps: {
          info,
        },
        options: {
          topBar: {
            visible: false,
            height: 0,
            drawBehind: false,
          },
          statusBar: {
            drawBehind: true,
            visible: true,
            style: getStatusBarStyle(theme.isDark),
            backgroundColor: 'transparent',
          },
          ...getNavigationBarOptions(theme['c-content-background']),
          layout: {
            componentBackgroundColor: theme['c-content-background'],
          },
          ...getPushOptions(() => ({
            push: {
              sharedElementTransitions: [
                {
                  fromId: `${NAV_SHEAR_NATIVE_IDS.songlistDetail_pic}_from_${info.id}`,
                  toId: `${NAV_SHEAR_NATIVE_IDS.songlistDetail_pic}_to_${info.id}`,
                  interpolation: { type: 'spring' },
                },
              ],
              elementTransitions: [
                {
                  id: NAV_SHEAR_NATIVE_IDS.songlistDetail_title,
                  alpha: {
                    from: 0, // We don't declare 'to' value as that is the element's current alpha value, here we're essentially animating from 0 to 1
                    duration: 300,
                  },
                  translationX: {
                    from: 16, // Animate translationX from 16dp to 0dp
                    duration: 300,
                  },
                },
              ],
              // content: {
              //   scaleX: {
              //     from: 1.2,
              //     to: 1,
              //     duration: 200,
              //   },
              //   scaleY: {
              //     from: 1.2,
              //     to: 1,
              //     duration: 200,
              //   },
              //   alpha: {
              //     from: 0,
              //     to: 1,
              //     duration: 200,
              //   },
              // },
            },
            pop: {
              sharedElementTransitions: [
                {
                  fromId: `${NAV_SHEAR_NATIVE_IDS.songlistDetail_pic}_to_${info.id}`,
                  toId: `${NAV_SHEAR_NATIVE_IDS.songlistDetail_pic}_from_${info.id}`,
                  interpolation: { type: 'spring' },
                },
              ],
              elementTransitions: [
                {
                  id: NAV_SHEAR_NATIVE_IDS.songlistDetail_title,
                  alpha: {
                    to: 0, // We don't declare 'to' value as that is the element's current alpha value, here we're essentially animating from 0 to 1
                    duration: 300,
                  },
                  translationX: {
                    to: 16, // Animate translationX from 16dp to 0dp
                    duration: 300,
                  },
                },
              ],
              // content: {
              //   alpha: {
              //     from: 1,
              //     to: 0,
              //     duration: 200,
              //   },
              // },
            },
          })),
        },
      },
    })
  })
}
export function pushCommentScreen(componentId: string) {
  /*
    Navigation.setDefaultOptions({
      topBar: {
        background: {
          color: '#039893',
        },
        title: {
          color: 'white',
        },
        backButton: {
          title: '', // Remove previous screen name from back button
          color: 'white',
        },
        buttonColor: 'white',
      },
      statusBar: {
        style: 'light',
      },
      layout: {
        orientation: ['portrait'],
      },
      bottomTabs: {
        titleDisplayMode: 'alwaysShow',
      },
      bottomTab: {
        textColor: 'gray',
        selectedTextColor: 'black',
        iconColor: 'gray',
        selectedIconColor: 'black',
      },
    })
  */
  requestAnimationFrame(() => {
    const theme = themeState.theme

    void Navigation.push(componentId, {
      component: {
        name: COMMENT_SCREEN,
        options: {
          topBar: {
            visible: false,
            height: 0,
            drawBehind: false,
          },
          statusBar: {
            drawBehind: true,
            visible: true,
            style: getStatusBarStyle(theme.isDark),
            backgroundColor: 'transparent',
          },
          ...getNavigationBarOptions(theme['c-content-background']),
          layout: {
            componentBackgroundColor: theme['c-content-background'],
          },
          ...getPushOptions(() => ({
            push: {
              content: {
                alpha: {
                  from: 0.5,
                  to: 1,
                  duration: 240,
                  interpolation: { type: 'fastOutSlowIn' },
                },
                translationX: {
                  from: windowSizeTools.getSize().width * 0.25,
                  to: 0,
                  duration: 260,
                  interpolation: { type: 'fastOutSlowIn' },
                },
              },
            },
            pop: {
              content: {
                alpha: {
                  from: 1,
                  to: 0.4,
                  duration: 220,
                  interpolation: { type: 'fastOutSlowIn' },
                },
                translationX: {
                  from: 0,
                  to: windowSizeTools.getSize().width * 0.25,
                  duration: 240,
                  interpolation: { type: 'fastOutSlowIn' },
                },
              },
            },
          })),
        },
      },
    })
  })
}

export function pushArtistAlbumScreen(componentId: string, params: ArtistAlbumRouteParams) {
  requestAnimationFrame(() => {
    const theme = themeState.theme
    void Navigation.push(componentId, {
      component: {
        name: ARTIST_ALBUM_SCREEN,
        passProps: { params },
        options: {
          topBar: { visible: false, height: 0, drawBehind: false },
          statusBar: {
            drawBehind: true,
            visible: true,
            style: getStatusBarStyle(theme.isDark),
            backgroundColor: 'transparent',
          },
          ...getNavigationBarOptions(theme['c-content-background']),
          layout: { componentBackgroundColor: theme['c-content-background'] },
          ...getPushOptions(() => ({
            push: {
              content: {
                alpha: { from: 0.5, to: 1, duration: 240, interpolation: { type: 'fastOutSlowIn' } },
                translationX: { from: windowSizeTools.getSize().width * 0.25, to: 0, duration: 260, interpolation: { type: 'fastOutSlowIn' } },
              },
            },
            pop: {
              content: {
                alpha: { from: 1, to: 0.4, duration: 220, interpolation: { type: 'fastOutSlowIn' } },
                translationX: { from: 0, to: windowSizeTools.getSize().width * 0.25, duration: 240, interpolation: { type: 'fastOutSlowIn' } },
              },
            },
          })),
        },
      },
    })
  })
}

export function showDrivingModeScreen() {
  requestAnimationFrame(() => {
    void Navigation.showModal({
      stack: {
        children: [{
          component: {
            name: DRIVING_MODE_SCREEN,
            options: {
              topBar: { visible: false, height: 0, drawBehind: false },
              statusBar: { drawBehind: true, visible: true, style: 'light', backgroundColor: 'transparent' },
              ...(Platform.OS == 'ios' && { modalPresentationStyle: OptionsModalPresentationStyle.fullScreen }),
              ...getNavigationBarOptions('#000000'),
              layout: { backgroundColor: '#000000', componentBackgroundColor: '#000000' },
            },
          },
        }],
      },
    })
  })
}

// export function pushSettingScreen(componentId: string) {
//   /*
//     Navigation.setDefaultOptions({
//       topBar: {
//         background: {
//           color: '#039893',
//         },
//         title: {
//           color: 'white',
//         },
//         backButton: {
//           title: '', // Remove previous screen name from back button
//           color: 'white',
//         },
//         buttonColor: 'white',
//       },
//       statusBar: {
//         style: 'light',
//       },
//       layout: {
//         orientation: ['portrait'],
//       },
//       bottomTabs: {
//         titleDisplayMode: 'alwaysShow',
//       },
//       bottomTab: {
//         textColor: 'gray',
//         selectedTextColor: 'black',
//         iconColor: 'gray',
//         selectedIconColor: 'black',
//       },
//     })
//   */
//     const theme = themeState.theme

//     void Navigation.push(componentId, {
//       component: {
//         name: SETTING_SCREEN,
//         options: {
//           topBar: {
//             visible: false,
//             height: 0,
//             drawBehind: false,
//           },
//           statusBar: {
//             drawBehind: true,
//             visible: true,
//             style: getStatusBarStyle(theme.isDark),
//             backgroundColor: 'transparent',
//           },
//           navigationBar: {
//             // visible: false,
//             backgroundColor: theme['c-content-background'],
//           },
//           layout: {
//             componentBackgroundColor: theme['c-content-background'],
//           },
//           animations: {
//             push: {
//               content: {
//                 translationX: {
//                   from: windowSizeTools.getSize().width,
//                   to: 0,
//                   duration: 300,
//                 },
//               },
//             },
//             pop: {
//               content: {
//                 translationX: {
//                   from: 0,
//                   to: windowSizeTools.getSize().width,
//                   duration: 300,
//                 },
//               },
//             },
//           },
//         },
//       },
//   })
// }

/*
export function pushSingleScreenApp() {
  Navigation.setRoot({
    root: {
      stack: {
        children: [{
          component: {
            name: SINGLE_APP_SCREEN,
            options: {
              topBar: {
                title: {
                  text: 'SINGLE SCREEN APP',
                },
                leftButtons: [
                  {
                    id: 'nav_user_btn',
                    icon: require('assets/icons/ic_nav_user.png'),
                    color: 'white',
                  },
                ],
                rightButtons: [
                  {
                    id: 'nav_logout_btn',
                    icon: require('assets/icons/ic_nav_logout.png'),
                    color: 'white',
                  },
                ],
              },
            },
          },
        }],
      },
    },
  })
}

export function pushTabBasedApp() {
  Navigation.setRoot({
    root: {
      bottomTabs: {
        children: [{
          stack: {
            children: [{
              component: {
                name: TAB1_SCREEN,
                options: {
                  topBar: {
                    title: {
                      text: 'TAB 1',
                    },
                    leftButtons: [
                      {
                        id: 'nav_user_btn',
                        icon: require('assets/icons/ic_nav_user.png'),
                        color: 'white',
                      },
                    ],
                    rightButtons: [
                      {
                        id: 'nav_logout_btn',
                        icon: require('assets/icons/ic_nav_logout.png'),
                        color: 'white',
                      },
                    ],
                  },
                },
              },
            }],
            options: {
              bottomTab: {
                icon: require('assets/icons/ic_tab_home.png'),
                testID: 'FIRST_TAB_BAR_BUTTON',
                text: 'Tab1',
              },
            },
          },
        },
        {
          stack: {
            children: [{
              component: {
                name: TAB2_SCREEN,
                options: {
                  topBar: {
                    title: {
                      text: 'TAB 2',
                    },
                    leftButtons: [
                      {
                        id: 'nav_user_btn',
                        icon: require('assets/icons/ic_nav_user.png'),
                        color: 'white',
                      },
                    ],
                    rightButtons: [
                      {
                        id: 'nav_logout_btn',
                        icon: require('assets/icons/ic_nav_logout.png'),
                        color: 'white',
                      },
                    ],
                  },
                },
              },
            }],
            options: {
              bottomTab: {
                icon: require('assets/icons/ic_tab_menu.png'),
                testID: 'SECOND_TAB_BAR_BUTTON',
                text: 'Tab2',
              },
            },
          },
        }],
      },
    },
  })
}
 */
