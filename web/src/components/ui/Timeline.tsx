import React from 'react';

export interface TimelineEvent {
  id?: string;
  status?: string;
  title: string;
  description?: string;
  locationName?: string;
  timestamp: string | Date;
  performedByName?: string;
  photoUrl?: string;
  isCompleted?: boolean;
}

export interface TimelineProps {
  events: TimelineEvent[];
  mode?: 'public' | 'detailed';
  className?: string;
}

export function Timeline({ events, mode = 'public', className = '' }: TimelineProps) {
  if (!events || events.length === 0) {
    return (
      <div className="timeline-empty" role="status">
        <p>Chưa có dữ liệu hành trình ghi nhận.</p>
      </div>
    );
  }

  return (
    <div className={`ops-timeline ${mode === 'detailed' ? 'ops-timeline--detailed' : ''} ${className}`}>
      <ol className="ops-timeline__list">
        {events.map((evt, idx) => {
          const isLatest = idx === events.length - 1;
          const formattedDate = typeof evt.timestamp === 'string' 
            ? evt.timestamp 
            : new Date(evt.timestamp).toLocaleString('vi-VN');

          return (
            <li 
              key={evt.id || `${idx}-${evt.timestamp}`} 
              className={`ops-timeline__item ${isLatest ? 'is-latest' : ''}`}
            >
              <div className="ops-timeline__marker" aria-hidden="true">
                <span className="ops-timeline__dot" />
              </div>
              
              <div className="ops-timeline__content">
                <div className="ops-timeline__header">
                  <strong className="ops-timeline__title">{evt.title}</strong>
                  <time className="ops-timeline__time">{formattedDate}</time>
                </div>

                {evt.locationName && (
                  <div className="ops-timeline__location">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M12 2a8 8 0 0 0-8 8c0 5.25 8 12 8 12s8-6.75 8-12a8 8 0 0 0-8-8z" />
                      <circle cx="12" cy="10" r="3" />
                    </svg>
                    <span>{evt.locationName}</span>
                  </div>
                )}

                {evt.description && (
                  <p className="ops-timeline__desc">{evt.description}</p>
                )}

                {mode === 'detailed' && evt.performedByName && (
                  <div className="ops-timeline__actor">
                    <small>Người thao tác: <strong>{evt.performedByName}</strong></small>
                  </div>
                )}

                {mode === 'detailed' && evt.photoUrl && (
                  <div className="ops-timeline__photo">
                    <a href={evt.photoUrl} target="_blank" rel="noreferrer">
                      <img src={evt.photoUrl} alt="Chứng từ mốc hành trình" />
                    </a>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
