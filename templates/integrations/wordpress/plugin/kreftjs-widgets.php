<?php
/**
 * Plugin Name: KreftJS Widgets
 * Description: Mount reactive .kreft components inside WordPress pages and posts via [kreft component="Counter" ...].
 * Version: 1.0.0
 */
if (!defined('ABSPATH')) { exit; }

function kreftjs_enqueue_assets() {
  $url = plugin_dir_url(__FILE__);
  wp_enqueue_script('kreftjs-runtime', $url . 'assets/kreftjs.js', array(), '1.0.0', true);
  wp_enqueue_script('kreftjs-wp-mount', $url . 'assets/kreft-wp-mount.js', array('kreftjs-runtime'), '1.0.0', true);
  wp_localize_script('kreftjs-wp-mount', 'kreftWp', array(
    'restUrl' => esc_url_raw(rest_url()),
    'nonce' => wp_create_nonce('wp_rest'),
    'componentsUrl' => esc_url_raw($url . 'components/'),
  ));
}
add_action('wp_enqueue_scripts', 'kreftjs_enqueue_assets');

function kreftjs_shortcode($atts) {
  $atts = is_array($atts) ? $atts : array();
  $raw = isset($atts['is']) ? $atts['is'] : (isset($atts['component']) ? $atts['component'] : '');
  $component = preg_replace('/[^A-Za-z0-9_-]/', '', (string) $raw);
  if ($component === '') { return ''; }
  unset($atts['is'], $atts['component']);
  return sprintf(
    '<div class="kreft-wp-island" data-kreft-component="%s" data-kreft-props="%s"></div>',
    esc_attr($component),
    esc_attr(wp_json_encode($atts))
  );
}
add_shortcode('kreft', 'kreftjs_shortcode');
