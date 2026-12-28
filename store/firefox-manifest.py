"""Prints the Firefox manifest, made from the Chrome one in manifest.json."""
import json, sys

m = json.load(open(sys.argv[1]))
del m['minimum_chrome_version'], m['side_panel']
m['background'] = {'scripts': ['background.js'], 'type': 'module'}
m['sidebar_action'] = {
    'default_title': 'HomeShelf', 'default_panel': 'sidepanel/sidepanel.html',
    'default_icon': m['action']['default_icon'], 'open_at_install': False,
}
m['commands'] = {'_execute_sidebar_action': m['commands']['_execute_action']}
# Firefox has no sidePanel, readingList or favicon API.
drop = {'sidePanel', 'readingList', 'favicon'}
m['permissions'] = [p for p in m['permissions'] if p not in drop]
# Firefox's default policy would turn http: sites and feeds into https:.
m['content_security_policy'] = {'extension_pages': "script-src 'self'; object-src 'self'"}
m['browser_specific_settings'] = {'gecko': {
    'id': 'home-cove@home-cove.extension',
    'strict_min_version': '148.0',  # location.ancestorOrigins, used by panel/frame.js
    # What the online features send to other services; see store/privacy-policy.md.
    'data_collection_permissions': {'required': ['browsingActivity', 'locationInfo', 'websiteContent']},
}}
print(json.dumps(m, indent=2, ensure_ascii=False))
