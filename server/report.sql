SELECT day,
       SUM(views) AS pv,
       SUM(starts) AS starts,
       SUM(clears) AS clears,
       SUM(play_seconds) AS play_seconds,
       SUM(CASE WHEN device = 'mobile' THEN views ELSE 0 END) AS mobile_views,
       ROUND(100.0 * SUM(CASE WHEN device = 'mobile' THEN views ELSE 0 END)
             / NULLIF(SUM(views), 0), 2) AS mobile_pv_percent
FROM daily_metrics
GROUP BY day
ORDER BY day DESC;
